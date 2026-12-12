import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectWidget, type WsCtor } from '@/lib/widget-client';
import frames from './fixtures/chilli-frames.json';

type F = Record<string, unknown>;
const F = frames as F[];
const wrap = (d: F) => JSON.stringify({ identifier: 'x', message: d });

class FakeWs {
  static last: FakeWs;
  sent: F[] = [];
  closed = false;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  constructor(public url: string, public init?: { headers: Record<string, string> }) { FakeWs.last = this; }
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close() { this.closed = true; this.onclose?.({}); }
  push(raw: string) { this.onmessage?.({ data: raw }); }
}
const Ws = FakeWs as unknown as WsCtor;

async function connected() {
  const p = connectWidget({ widgetId: 'w1', origin: 'https://s.test', wsImpl: Ws });
  const ws = FakeWs.last;
  ws.onopen?.({});
  ws.push(wrap(F[0]));
  ws.push(JSON.stringify({ identifier: 'x', type: 'confirm_subscription' }));
  return { client: await p, ws };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('widget client', () => {
  it('subscribes with Origin, gets greeting', async () => {
    const { client, ws } = await connected();
    expect(ws.init?.headers.Origin).toBe('https://s.test');
    expect(ws.sent[0].command).toBe('subscribe');
    expect(client.greeting).toBe('Oi! Posso te ajudar a escolher seu Chilli?');
  });

  it('assembles streamed blocks and ends after turn + quiet', async () => {
    const { client, ws } = await connected();
    const p = client.send('oi');
    const out = JSON.parse(String(ws.sent[1].data));
    expect(ws.sent[1].command).toBe('message');
    expect(out).toMatchObject({ action: 'receive', content: 'oi', attachment_ids: [] });
    ws.push('not json');
    ws.push(JSON.stringify({ type: 'ping', message: 1 }));
    ws.push(wrap(F[6]));
    ws.push(wrap(F[7]));
    await vi.advanceTimersByTimeAsync(1000);
    ws.push(wrap(F[8])); // turn
    await vi.advanceTimersByTimeAsync(1000); // not yet: quiet window still open
    let settled = false;
    void p.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    const r = await p;
    expect(r.text).toContain('rosto redondo');
    expect(r.text).toContain('Você quer de sol');
    expect(r.productsShown).toBe(0);
  });

  it('counts products and ignores status frames', async () => {
    const { client, ws } = await connected();
    const p = client.send('algo discreto');
    for (const i of [9, 10, 11, 12, 13, 14, 15]) ws.push(wrap(F[i]));
    await vi.advanceTimersByTimeAsync(2000);
    const r = await p;
    expect(r.productsShown).toBe(3);
    expect(r.text).toContain('Separei');
    expect(r.text).not.toContain('search_results');
  });

  it('rejects on reply timeout', async () => {
    const { client } = await connected();
    const p = client.send('oi').catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(45_001);
    expect(await p).toBe('widget reply timeout');
  });

  it('rejects on abort and when already aborted', async () => {
    const { client } = await connected();
    const ac = new AbortController();
    const p = client.send('oi', { signal: ac.signal }).catch((e: Error) => e.name);
    ac.abort();
    expect(await p).toBe('AbortError');
    expect(await client.send('x', { signal: ac.signal }).catch((e: Error) => e.name)).toBe('AbortError');
  });

  it('rejects when the socket closes mid-reply', async () => {
    const { client, ws } = await connected();
    const p = client.send('oi').catch((e: Error) => e.message);
    ws.push(wrap(F[6]));
    ws.onclose?.({});
    expect(await p).toBe('widget socket closed');
  });

  it('fails connect on timeout', async () => {
    const p = connectWidget({ widgetId: 'w', origin: 'https://s.test', wsImpl: Ws }).catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(10_001);
    expect(await p).toBe('widget connect timeout');
  });

  it('ignores a late greeting turn that arrives after a message was sent', async () => {
    const { client, ws } = await connected();
    const p = client.send('oi');
    ws.push(wrap(F[1])); // greeting turn
    ws.push(wrap(F[6]));
    ws.push(wrap(F[8]));
    await vi.advanceTimersByTimeAsync(2000);
    const r = await p;
    expect(r.text).not.toContain('Posso te ajudar');
    expect(r.text).toContain('rosto redondo');
  });
});
