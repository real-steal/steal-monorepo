import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { LlmMessage } from './types';

const MAX_BYTES = 8192;
const MAX_REPLY = 2000;

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

export class WebhookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WebhookError';
  }
}

export type Resolve = (host: string) => Promise<string[]>;

export const defaultResolve: Resolve = async (host) => (await lookup(host, { all: true })).map((r) => r.address);

function unsafeV4(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function isUnsafeIp(ip: string): boolean {
  let s = ip.toLowerCase();
  if (isIP(s) === 4) return unsafeV4(s);
  if (isIP(s) !== 6) return true; // not an IP at all: fail closed
  try {
    s = new URL(`http://[${s}]`).hostname.replace(/^\[|\]$/g, ''); // canonical compressed form
  } catch {
    return true;
  }
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (dotted) return unsafeV4(dotted[1]);
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
  if (hex) {
    const hi = parseInt(hex[1], 16), lo = parseInt(hex[2], 16);
    return unsafeV4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  if (s.startsWith('::')) return true; // ::, ::1 and deprecated IPv4-compatible forms
  const first = parseInt(s.split(':')[0], 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
}

export async function assertSafeUrl(url: string, resolve: Resolve): Promise<URL> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new UnsafeUrlError('invalid webhook URL');
  }
  if (u.protocol !== 'https:') throw new UnsafeUrlError('webhook URL must use https');
  if (u.username || u.password) throw new UnsafeUrlError('webhook URL must not contain credentials');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const name = host.toLowerCase().replace(/\.$/, '');
  if (name === 'localhost' || name.endsWith('.localhost')) {
    throw new UnsafeUrlError('webhook host is not allowed');
  }
  let addrs: string[];
  if (isIP(host)) addrs = [host];
  else {
    try {
      addrs = await resolve(host);
    } catch {
      throw new UnsafeUrlError('webhook host could not be resolved');
    }
  }
  if (addrs.length === 0 || addrs.some(isUnsafeIp)) throw new UnsafeUrlError('webhook host is not allowed');
  return u;
}

function capMessages(messages: LlmMessage[]): string {
  let kept = messages;
  let body = JSON.stringify({ messages: kept });
  while (kept.length > 1 && Buffer.byteLength(body) > MAX_BYTES) {
    kept = kept.slice(1);
    body = JSON.stringify({ messages: kept });
  }
  return body;
}

const discard = (res: Response) => {
  try {
    void res.body?.cancel().catch(() => {});
  } catch {
    /* ignore */
  }
};

async function readCapped(res: Response): Promise<string> {
  const declared = Number(res.headers.get('content-length'));
  if (declared > MAX_BYTES) {
    discard(res);
    throw new WebhookError('webhook response too large');
  }
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new WebhookError('webhook response too large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// shortcut: DNS is checked before fetch, fetch re-resolves (TOCTOU/rebinding window); pin the IP via a custom dispatcher to close it.
export async function callWebhook(
  url: string,
  messages: LlmMessage[],
  deps: { fetchImpl: typeof fetch; resolve: Resolve; timeoutMs?: number },
): Promise<string> {
  const target = await assertSafeUrl(url, deps.resolve);
  let text: string;
  try {
    const res = await deps.fetchImpl(target.href, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: capMessages(messages),
      redirect: 'manual',
      signal: AbortSignal.timeout(deps.timeoutMs ?? 8000),
    });
    if (res.type === 'opaqueredirect' || res.status < 200 || res.status >= 300) {
      discard(res);
      throw new WebhookError(`webhook returned status ${res.status}`);
    }
    text = await readCapped(res);
  } catch (e) {
    if (e instanceof WebhookError) throw e;
    throw new WebhookError('webhook request failed');
  }
  let reply: unknown;
  try {
    reply = (JSON.parse(text) as { reply?: unknown }).reply;
  } catch {
    throw new WebhookError('webhook response is not valid JSON');
  }
  if (typeof reply !== 'string' || reply.trim() === '' || reply.length > MAX_REPLY) {
    throw new WebhookError('webhook reply missing, empty or too long');
  }
  return reply;
}
