import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getRunRoute } from '@/app/api/runs/[id]/route';
import { GET as getEventsRoute } from '@/app/api/runs/[id]/events/route';
import { GET as getExportRoute } from '@/app/api/runs/[id]/export/route';
import { POST } from '@/app/api/runs/route';
import { getRun, resetStoreForTests, subscribe, subscriberCount } from '@/lib/run-store';
import { setRunRealTestImpl, setRunTestImpl } from '@/lib/run-service';
import { parseCaseFile } from '@/lib/case-format';
import type { RunEvent } from '@/lib/types';

const SENTINEL = 'sk-sentinel-123';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
// Real stores allow 1 active run each: rotate so the generic tests can still start two at once.
let rot = 0;
const REAL_IDS = ['chilli-beans', 'larroude'];
const post = (body: unknown) => POST(new Request('http://x/api/runs', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(typeof body === 'object' && body && !('storeId' in body) ? { storeId: REAL_IDS[rot++ % 2], ...body } : body) }));
const events = (id: string, qs = '', signal?: AbortSignal) => getEventsRoute(new Request(`http://x/api/runs/${id}/events${qs}`, { signal }), ctx(id));
const scripted: RunEvent[] = [{ type: 'started', persona: 'indeciso' }, { type: 'notice', text: 'a' }, { type: 'notice', text: 'b' }, { type: 'notice', text: 'c' }, { type: 'done' }];

// fake runner: emits the script synchronously, or waits on `gate` and then emits it
let gate: Promise<void> | null = null;
const useFake = () => {
  const fake = (async (_in: unknown, deps: { emit: (e: RunEvent) => void }) => {
    if (gate) await gate;
    scripted.forEach(deps.emit);
  }) as never;
  setRunTestImpl(fake);
  setRunRealTestImpl(fake);
};
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  resetStoreForTests();
  process.env.OPENCODE_API_KEY = SENTINEL;
  gate = null;
  rot = 0;
  useFake();
});
afterEach(() => {
  setRunTestImpl(null);
  setRunRealTestImpl(null);
});

describe('POST /api/runs', () => {
  it('400 on invalid persona, creates nothing', async () => {
    gate = new Promise(() => {}); // a wrongly created run would stay running and hold a slot
    expect((await post({ persona: 'nope' })).status).toBe(400);
    expect((await post({ persona: 'indeciso' })).status).toBe(201);
    expect((await post({ persona: 'indeciso' })).status).toBe(201);
    expect((await post({ persona: 'indeciso' })).status).toBe(429);
  });

  it('400 on invalid JSON and non-string webhookUrl', async () => {
    expect((await post('{oops')).status).toBe(400);
    expect((await post({ persona: 'indeciso', webhookUrl: 5 })).status).toBe(400);
  });

  it('429 on 3rd while 2 run; the 2 keep running', async () => {
    gate = new Promise(() => {});
    const a = await (await post({ persona: 'indeciso' })).json();
    const b = await (await post({ persona: 'agressivo' })).json();
    const res = await post({ persona: 'cacador' });
    expect(res.status).toBe(429);
    expect(getRun(a.id)?.status).toBe('running');
    expect(getRun(b.id)?.status).toBe('running');
  });

  it('500 and no run when key missing', async () => {
    gate = new Promise(() => {});
    delete process.env.OPENCODE_API_KEY;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post({ persona: 'indeciso' });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'server misconfigured' });
    expect(spy).toHaveBeenCalledWith('OPENCODE_API_KEY is not set');
    spy.mockRestore();
    process.env.OPENCODE_API_KEY = SENTINEL;
    expect((await post({ persona: 'indeciso' })).status).toBe(201);
    expect((await post({ persona: 'indeciso' })).status).toBe(201);
    expect((await post({ persona: 'indeciso' })).status).toBe(429);
  });

  it('error event then done when the runner rejects, without upstream text', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    setRunTestImpl((async () => { throw new Error('boom'); }) as never);
    const { id } = await (await post({ storeId: 'moda', persona: 'indeciso' })).json();
    await tick();
    const evs = getRun(id)!.events;
    expect(evs.map((e) => e.type)).toEqual(['error', 'done']);
    expect(JSON.stringify(evs)).not.toContain('boom');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('appends done when the runner resolves without it, freeing the slot', async () => {
    setRunTestImpl((async () => {}) as never);
    const { id } = await (await post({ storeId: 'moda', persona: 'indeciso' })).json();
    await tick();
    expect(getRun(id)?.events.map((e) => e.type)).toEqual(['done']);
    expect(getRun(id)?.status).toBe('done');
  });

  it('no second error/done when the runner emits done then throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    setRunTestImpl((async (_i: unknown, d: { emit: (e: RunEvent) => void }) => { d.emit({ type: 'done' }); throw new Error('late'); }) as never);
    const { id } = await (await post({ storeId: 'moda', persona: 'indeciso' })).json();
    await tick();
    expect(getRun(id)?.events.map((e) => e.type)).toEqual(['done']);
    spy.mockRestore();
  });
});

describe('GET /api/runs/[id]', () => {
  it('snapshot and 404', async () => {
    const { id } = await (await post({ persona: 'indeciso' })).json();
    await tick();
    const body = await (await getRunRoute(new Request('http://x'), ctx(id))).json();
    expect(body).toMatchObject({ id, persona: 'indeciso', status: 'done' });
    expect(body.events).toHaveLength(5);
    expect((await getRunRoute(new Request('http://x'), ctx('nope'))).status).toBe(404);
  });
});

describe('GET /api/runs/[id]/events', () => {
  const parse = (txt: string) => txt.split('\n\n').filter(Boolean).map((m) => ({ id: m.match(/^id: (\d+)/)![1], data: JSON.parse(m.match(/data: (.*)$/m)![1]) }));

  it('replays all, or from N, and closes after done', async () => {
    const { id } = await (await post({ persona: 'indeciso' })).json();
    await tick();
    const all = await events(id);
    expect(all.headers.get('content-type')).toBe('text/event-stream');
    expect(all.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(parse(await all.text())).toHaveLength(5);
    const from = parse(await (await events(id, '?from=3')).text());
    expect(from.map((m) => m.id)).toEqual(['3', '4']);
    expect(parse(await (await events(id, '?from=-2')).text())).toHaveLength(5);
  });

  it('streams live then closes on done', async () => {
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    const { id } = await (await post({ persona: 'indeciso' })).json();
    const res = await events(id);
    open();
    expect(parse(await res.text())).toHaveLength(5);
  });

  it('reconnect mid-run with from=0 replays history then continues, no duplicates or gaps', async () => {
    let open!: () => void;
    const second = new Promise<void>((r) => (open = r));
    setRunTestImpl((async (_i: unknown, d: { emit: (e: RunEvent) => void }) => {
      scripted.slice(0, 2).forEach(d.emit);
      await second;
      scripted.slice(2).forEach(d.emit);
    }) as never);
    const { id } = await (await post({ persona: 'indeciso' })).json();
    await tick();
    const res = await events(id, '?from=0');
    open();
    expect(parse(await res.text()).map((m) => m.id)).toEqual(['0', '1', '2', '3', '4']);
  });

  it('from beyond the size waits and delivers only new events', async () => {
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    const { id } = await (await post({ persona: 'indeciso' })).json();
    const ac = new AbortController();
    const res = await events(id, '?from=99', ac.signal);
    open();
    await tick();
    expect(getRun(id)?.status).toBe('done'); // run finished, stream still open and empty
    ac.abort();
    expect(await res.text()).toBe('');
  });

  it('404 for unknown id', async () => {
    expect((await events('nope')).status).toBe(404);
  });

  it('abort removes the subscriber while the run completes', async () => {
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    const { id } = await (await post({ persona: 'indeciso' })).json();
    let count = 0;
    const probe = subscribe(id, () => count++);
    const ac = new AbortController();
    const res = await events(id, '', ac.signal);
    expect(subscriberCount(id)).toBe(2);
    ac.abort();
    await tick();
    expect(subscriberCount(id)).toBe(1);
    await tick();
    open();
    await tick();
    expect(getRun(id)?.status).toBe('done');
    expect(count).toBe(5); // probe still sees everything
    probe();
    // aborted stream no longer receives: reading yields nothing past close
    expect((await res.text()).includes('"done"')).toBe(false);
  });

  it('never leaks the api key', async () => {
    const { id } = await (await post({ persona: 'indeciso' })).json();
    await tick();
    const bodies = [await (await getRunRoute(new Request('http://x'), ctx(id))).text(), await (await events(id)).text(), await (await post({ persona: 'x' })).text()];
    delete process.env.OPENCODE_API_KEY;
    bodies.push(await (await post({ persona: 'indeciso' })).text());
    for (const b of bodies) expect(b).not.toContain(SENTINEL);
  });
});

describe('GET /api/runs/[id]/export', () => {
  const exp = (id: string) => getExportRoute(new Request(`http://x/api/runs/${id}/export`), ctx(id));
  it('200 CaseFile for a finished run, exact events, no secrets', async () => {
    const { id } = await (await post({ persona: 'cacador', storeId: 'beleza' })).json();
    await tick();
    const res = await exp(id);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toBe(`attachment; filename="steal-${id}.json"`);
    const text = await res.text();
    expect(text).not.toContain(SENTINEL);
    const body = JSON.parse(text);
    expect(body).toMatchObject({ version: 1, persona: 'cacador', storeId: 'beleza', events: scripted });
    expect(Number.isNaN(Date.parse(body.recordedAt))).toBe(false);
    expect(() => parseCaseFile(body)).not.toThrow();
  });
  it('404 unknown id, 409 unfinished, never leaks key', async () => {
    gate = new Promise(() => {});
    const { id } = await (await post({ persona: 'indeciso' })).json();
    const nf = await exp('nope');
    const run = await exp(id);
    expect(nf.status).toBe(404);
    expect(run.status).toBe(409);
    expect(await nf.text() + await run.text()).not.toContain(SENTINEL);
  });
});

describe('POST /api/runs webhookUrl', () => {
  const seen: unknown[] = [];
  beforeEach(() => {
    resetStoreForTests();
    process.env.OPENCODE_API_KEY = 'sk-test';
    seen.length = 0;
    setRunTestImpl((async (_i: unknown, deps: { emit: (e: RunEvent) => void; webhook?: unknown }) => {
      seen.push(deps.webhook);
      deps.emit({ type: 'done' });
    }) as never);
  });
  afterEach(() => setRunTestImpl(null));

  it('forwards a valid url as deps.webhook', async () => {
    expect((await post({ storeId: 'moda', persona: 'indeciso', webhookUrl: 'https://a.example/h' })).status).toBe(201);
    await tick();
    expect(seen[0]).toMatchObject({ url: 'https://a.example/h', call: expect.any(Function) });
  });
  it.each(['', '   '])('treats %j as none', async (webhookUrl) => {
    expect((await post({ storeId: 'moda', persona: 'indeciso', webhookUrl })).status).toBe(201);
    await tick();
    expect(seen).toEqual([undefined]);
  });
  it.each([5, 'https://a.example/' + 'x'.repeat(3000)])('400 for case %#', async (webhookUrl) => {
    expect((await post({ storeId: 'moda', persona: 'indeciso', webhookUrl })).status).toBe(400);
  });
  it('unsafe url still creates the run; real call is blocked before fetch', async () => {
    const realFetch = globalThis.fetch;
    const spy = vi.fn(async () => { throw new Error('network call!'); });
    globalThis.fetch = spy as never;
    try {
      expect((await post({ storeId: 'moda', persona: 'indeciso', webhookUrl: 'http://localhost:9/' })).status).toBe(201);
      await tick();
      const w = seen[0] as { call: (u: string, m: []) => Promise<string> };
      await expect(w.call('http://localhost:9/', [])).rejects.toThrow();
      expect(spy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
