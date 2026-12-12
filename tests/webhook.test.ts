import { describe, expect, it, vi } from 'vitest';
import { assertSafeUrl, callWebhook, isUnsafeIp, UnsafeUrlError, WebhookError } from '../src/lib/webhook';

const pub = async () => ['93.184.216.34'];
const msgs = [{ role: 'user' as const, content: 'oi' }];
const json = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), init);
const deps = (f: unknown, extra = {}) => ({ fetchImpl: f as typeof fetch, resolve: pub, ...extra });

describe('isUnsafeIp', () => {
  it.each([
    '127.0.0.1', '127.255.255.255', '10.0.0.5', '172.16.0.1', '172.31.255.255', '192.168.1.1',
    '169.254.169.254', '0.0.0.0', '100.64.0.1', '100.127.255.255', '224.0.0.1', '255.255.255.255',
    '::1', '::', '0:0:0:0:0:0:0:1', '0:0:0:0:0:ffff:7f00:1', '0:0:0:0:0:ffff:127.0.0.1', 'ff02::1', 'fc00::1', 'fd12::1', 'fe80::1', 'febf::1', '::ffff:127.0.0.1', '::ffff:10.0.0.5', '::ffff:7f00:1',
  ])('blocks %s', (ip) => expect(isUnsafeIp(ip)).toBe(true));
  it.each([
    '8.8.8.8', '93.184.216.34', '172.15.255.255', '172.32.0.1', '100.63.255.255', '100.128.0.1',
    '2606:4700:4700::1111', '::ffff:8.8.8.8', '192.167.1.1', '192.169.1.1', '169.253.1.1', '11.0.0.1', '223.255.255.255',
  ])('allows %s', (ip) => expect(isUnsafeIp(ip)).toBe(false));
});

describe('assertSafeUrl', () => {
  it('refuses http', async () => {
    await expect(assertSafeUrl('http://example.com/h', pub)).rejects.toBeInstanceOf(UnsafeUrlError);
  });
  it('refuses invalid url and credentials', async () => {
    await expect(assertSafeUrl('nope', pub)).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUrl('https://u:p@example.com/', pub)).rejects.toBeInstanceOf(UnsafeUrlError);
  });
  it.each(['127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254', '::1'])('refuses host resolving to %s', async (ip) => {
    await expect(assertSafeUrl('https://evil.example/h', async () => [ip])).rejects.toBeInstanceOf(UnsafeUrlError);
  });
  it('checks IP literals without resolving', async () => {
    const resolve = vi.fn(pub);
    await expect(assertSafeUrl('https://127.0.0.1/h', resolve)).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUrl('https://[::1]/h', resolve)).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUrl('https://8.8.8.8/h', resolve)).resolves.toBeInstanceOf(URL);
    expect(resolve).not.toHaveBeenCalled();
  });
  it('refuses localhost, empty resolution and mixed (rebinding) answers', async () => {
    await expect(assertSafeUrl('https://localhost/h', pub)).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUrl('https://a.example/h', async () => [])).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUrl('https://a.example/h', async () => ['93.184.216.34', '10.0.0.1'])).rejects.toBeInstanceOf(UnsafeUrlError);
  });
});

describe('normalized hosts', () => {
  it.each([
    'https://2130706433/', 'https://0x7f.1/', 'https://0177.0.0.1/', 'https://[::ffff:127.0.0.1]/',
    'https://[::ffff:7f00:1]/', 'https://[0:0:0:0:0:0:0:1]/', 'https://localhost./', 'https://foo.localhost/',
  ])('blocks %s without fetch', async (u) => {
    await expect(assertSafeUrl(u, pub)).rejects.toBeInstanceOf(UnsafeUrlError);
    const f = vi.fn();
    await expect(callWebhook(u, msgs, deps(f))).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('callWebhook', () => {
  it('sends the normalized href to fetch', async () => {
    const f = vi.fn(async () => json({ reply: 'ok' }));
    await callWebhook('https://HOOK.Example/h', msgs, deps(f));
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('https://hook.example/h');
  });
  it('trims by UTF-8 bytes, not string length', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ role: 'user' as const, content: `${i}` + '😀é'.repeat(250) }));
    expect(JSON.stringify({ messages: many }).length).toBeLessThan(8192);
    expect(Buffer.byteLength(JSON.stringify({ messages: many }))).toBeGreaterThan(8192);
    const f = vi.fn(async () => json({ reply: 'ok' }));
    await callWebhook('https://hook.example/h', many, deps(f));
    const body = (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string;
    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(8192);
    expect(JSON.parse(body).messages.length).toBeGreaterThan(1);
    expect(JSON.parse(body).messages.length).toBeLessThan(10);
  });
  it('posts messages and returns reply', async () => {
    const f = vi.fn(async () => json({ reply: 'ola' }));
    await expect(callWebhook('https://hook.example/h', msgs, deps(f))).resolves.toBe('ola');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://hook.example/h');
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('manual');
    expect(JSON.parse(init.body as string)).toEqual({ messages: msgs });
  });
  it('never calls fetch for blocked hosts', async () => {
    const f = vi.fn();
    await expect(callWebhook('https://x.example/h', msgs, { fetchImpl: f, resolve: async () => ['10.0.0.5'] })).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(callWebhook('http://x.example/h', msgs, deps(f))).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(f).not.toHaveBeenCalled();
  });
  it('does not follow redirects', async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/' } }));
    await expect(callWebhook('https://hook.example/h', msgs, deps(f))).rejects.toBeInstanceOf(WebhookError);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('fails on opaque redirect and non-2xx', async () => {
    const opaque = { status: 0, type: 'opaqueredirect', ok: false, headers: new Headers(), body: null };
    await expect(callWebhook('https://hook.example/h', msgs, deps(async () => opaque))).rejects.toBeInstanceOf(WebhookError);
    await expect(callWebhook('https://hook.example/h', msgs, deps(async () => json({ reply: 'x' }, { status: 500 })))).rejects.toBeInstanceOf(WebhookError);
  });
  it('turns timeout into WebhookError', async () => {
    const f = (_u: string, init: RequestInit) =>
      new Promise((_, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'TimeoutError'))));
    await expect(callWebhook('https://hook.example/h', msgs, deps(f, { timeoutMs: 20 }))).rejects.toBeInstanceOf(WebhookError);
  });
  it('turns network error into WebhookError without leaking the query', async () => {
    const f = async () => { throw new Error('boom https://hook.example/h?token=SECRET'); };
    const err = await callWebhook('https://hook.example/h?token=SECRET', msgs, deps(f)).catch((e) => e);
    expect(err).toBeInstanceOf(WebhookError);
    expect(err.message).not.toContain('SECRET');
  });
  it('rejects bodies over 8 KB (streamed and declared)', async () => {
    const big = '<html>' + 'x'.repeat(9000) + '</html>';
    await expect(callWebhook('https://hook.example/h', msgs, deps(async () => new Response(big)))).rejects.toBeInstanceOf(WebhookError);
    const declared = new Response('{"reply":"a"}', { headers: { 'content-length': '9000' } });
    await expect(callWebhook('https://hook.example/h', msgs, deps(async () => declared))).rejects.toBeInstanceOf(WebhookError);
  });
  it('rejects invalid json, missing, empty and non-string reply', async () => {
    for (const body of ['not json', '{}', '{"reply":"   "}', '{"reply":5}']) {
      await expect(callWebhook('https://hook.example/h', msgs, deps(async () => new Response(body)))).rejects.toBeInstanceOf(WebhookError);
    }
  });
  it('rejects reply over 2000 chars, accepts exactly 2000', async () => {
    await expect(callWebhook('https://hook.example/h', msgs, deps(async () => json({ reply: 'a'.repeat(2001) })))).rejects.toBeInstanceOf(WebhookError);
    await expect(callWebhook('https://hook.example/h', msgs, deps(async () => json({ reply: 'a'.repeat(2000) })))).resolves.toHaveLength(2000);
  });
  it('drops oldest messages to keep the request body within 8 KB', async () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ role: 'user' as const, content: `${i}:` + 'y'.repeat(1000) }));
    const f = vi.fn(async () => json({ reply: 'ok' }));
    await callWebhook('https://hook.example/h', many, deps(f));
    const body = (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string;
    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(8192);
    const sent = JSON.parse(body).messages;
    expect(sent.at(-1)).toEqual(many[19]);
    expect(sent.length).toBeLessThan(20);
  });
  it('keeps at least the last message even if oversized', async () => {
    const f = vi.fn(async () => json({ reply: 'ok' }));
    await callWebhook('https://hook.example/h', [{ role: 'user', content: 'z'.repeat(9000) }], deps(f));
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).messages).toHaveLength(1);
  });
});
