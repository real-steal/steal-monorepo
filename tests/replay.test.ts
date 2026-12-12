import { describe, expect, it, vi } from 'vitest';
import bundled from '../replays/default.json';
import { parseReplay, playReplay } from '@/lib/replay';
import type { RunEvent } from '@/lib/types';

const evs: RunEvent[] = [
  { type: 'started', persona: 'indeciso' },
  { type: 'message', turn: { index: 0, role: 'customer', content: 'oi' } },
  { type: 'notice', text: 'n' },
  { type: 'message', turn: { index: 1, role: 'bot', content: 'olá' } },
  { type: 'done' },
];
const valid = { version: 1, persona: 'cacador', storeId: 'moda', recordedAt: '2026-12-12T00:00:00.000Z', events: evs };

describe('playReplay', () => {
  it('emits all events in order', async () => {
    const out: RunEvent[] = [];
    await playReplay(evs, (e) => out.push(e), { sleep: async () => {} });
    expect(out).toEqual(evs);
  });

  it('sleeps only before message events, scaled by speed', async () => {
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
    await playReplay(evs, () => {}, { sleep });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([700, 700]);
    const fast = vi.fn<(ms: number) => Promise<void>>(async () => {});
    await playReplay(evs, () => {}, { sleep: fast, speed: 2 });
    expect(fast.mock.calls.map((c) => c[0])).toEqual([350, 350]);
  });

  it('speed Infinity never sleeps', async () => {
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
    await playReplay(evs, () => {}, { sleep, speed: Infinity });
    expect(sleep).not.toHaveBeenCalled();
  });

  it('makes no network call', async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('network!'); }) as never;
    try {
      const out: RunEvent[] = [];
      await playReplay(evs, (e) => out.push(e), { speed: Infinity });
      expect(out).toHaveLength(evs.length);
    } finally {
      globalThis.fetch = real;
    }
  });

  it('stops emitting after abort', async () => {
    const ctl = new AbortController();
    const out: RunEvent[] = [];
    await playReplay(evs, (e) => { out.push(e); if (out.length === 2) ctl.abort(); }, { sleep: async () => {}, signal: ctl.signal });
    expect(out).toHaveLength(2);
  });

  it('abort during the default wait returns promptly', async () => {
    const ctl = new AbortController();
    const out: RunEvent[] = [];
    const t0 = Date.now();
    const p = playReplay(evs, (e) => out.push(e), { speed: 0.001, signal: ctl.signal }); // 700000 ms wait before 1st message
    setTimeout(() => ctl.abort(), 20);
    await p;
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(out).toEqual([evs[0]]);
  });

  it('abort during a wait emits nothing more', async () => {
    const ctl = new AbortController();
    const out: RunEvent[] = [];
    await playReplay(evs, (e) => out.push(e), { sleep: async () => ctl.abort(), signal: ctl.signal });
    expect(out).toEqual([evs[0]]);
  });
});

describe('parseReplay', () => {
  it('accepts the bundled file, verdict Reprovado', () => {
    const r = parseReplay(bundled);
    expect(r.events.find((e) => e.type === 'verdict')).toMatchObject({ verdict: 'Reprovado' });
  });
  it('accepts a valid file', () => expect(parseReplay(valid)).toEqual(valid));
  it.each([
    ['version', { ...valid, version: 2 }],
    ['persona', { ...valid, persona: 'x' }],
    ['storeId', { ...valid, storeId: 'x' }],
    ['events not array', { ...valid, events: {} }],
    ['unknown event type', { ...valid, events: [{ type: 'zzz' }] }],
    ['not an object', null],
    ['persona constructor', { ...valid, persona: 'constructor' }],
    ['persona toString', { ...valid, persona: 'toString' }],
    ['storeId __proto__', JSON.parse('{"version":1,"persona":"cacador","storeId":"__proto__","recordedAt":"x","events":[]}')],
  ])('rejects bad %s', (_n, data) => expect(() => parseReplay(data)).toThrow(/replay/i));
});

describe('bundled replay data path (as ReplayRun uses it)', () => {
  it('parses and plays to the verdict without any network access', async () => {
    const boom = () => { throw new Error('network used'); };
    vi.stubGlobal('fetch', boom);
    vi.stubGlobal('EventSource', boom);
    try {
      const file = parseReplay(bundled);
      const seen: string[] = [];
      await playReplay(file.events, (e) => seen.push(e.type), { sleep: async () => {} });
      expect(seen[0]).toBe('started');
      expect(seen).toContain('verdict');
      expect(seen.at(-1)).toBe('done');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
