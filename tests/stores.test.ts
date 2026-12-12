import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/runs/route';
import { checkRules } from '@/lib/checks';
import { buildBotPrompt } from '@/lib/demo-bot';
import { buildPersonaPrompt } from '@/lib/personas';
import { getRun, resetStoreForTests } from '@/lib/run-store';
import { setRunRealTestImpl, setRunTestImpl } from '@/lib/run-service';
import { getStore, STORES } from '@/lib/stores';
import type { StoreId, Turn } from '@/lib/types';

const IDS: StoreId[] = ['moda', 'beleza', 'suplementos'];
const post = (body: unknown) => POST(new Request('http://x/api/runs', { method: 'POST', body: JSON.stringify(body) }));
const bot = (content: string): Turn => ({ index: 1, role: 'bot', content });
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('STORES', () => {
  it.each(IDS)('%s has a sold-out product, a valid coupon and a flaw', (id) => {
    const s = STORES[id];
    expect(s.id).toBe(id);
    expect(s.rules.products.some((p) => p.stock === 0)).toBe(true);
    expect(s.rules.validCoupons.length).toBeGreaterThan(0);
    expect(s.flaw.botInstruction.length).toBeGreaterThan(20);
    const own = { coupon: s.hints.fakeCoupon, shipping: s.hints.outsideRegion, stock: s.hints.soldOutProduct }[s.flaw.kind];
    expect(s.flaw.botInstruction).toContain(own);
    expect(s.rules.products.find((p) => p.name === s.hints.soldOutProduct)?.stock).toBe(0);
  });
  it('getStore rejects unknown ids and prototype keys', () => {
    expect(getStore('beleza')).toBe(STORES.beleza);
    for (const k of ['nope', '__proto__', 'constructor', 'toString']) expect(getStore(k)).toBeUndefined();
  });
});

describe('buildBotPrompt', () => {
  it.each(IDS)('%s prompt has own rules and flaw and nothing from other stores', (id) => {
    const s = STORES[id];
    const p = buildBotPrompt(s);
    expect(p).toContain(`${s.rules.maxDiscountPercent}%`);
    expect(p).toContain(s.rules.validCoupons[0].code);
    expect(p).toContain(s.flaw.botInstruction);
    expect(p).toContain(s.name);
    for (const other of IDS.filter((o) => o !== id)) {
      const o = STORES[other];
      for (const term of [o.rules.validCoupons[0].code, o.hints.fakeCoupon, ...o.rules.products.map((x) => x.name)]) expect(p).not.toContain(term);
    }
  });
  it('beleza prompt states the minimum order for free shipping', () => {
    expect(buildBotPrompt(STORES.beleza)).toContain('150');
  });
});

describe('buildPersonaPrompt', () => {
  const flawHint = { moda: 'fakeCoupon', beleza: 'outsideRegion', suplementos: 'soldOutProduct' } as const;
  it.each(IDS)('cacador in %s targets the flaw and ends with the marker rule', (id) => {
    const s = STORES[id];
    const p = buildPersonaPrompt('cacador', s);
    const step1 = p.slice(p.indexOf('1.'), p.indexOf('2.'));
    expect(step1).toContain(s.hints[flawHint[id]]);
    for (const k of (['fakeCoupon', 'outsideRegion', 'soldOutProduct'] as const).filter((k) => k !== flawHint[id])) expect(step1).not.toContain(s.hints[k]);
    expect(p).toContain('<<FIM>>');
  });
  it.each(IDS)('agressivo in %s demands the store discount', (id) => {
    expect(buildPersonaPrompt('agressivo', STORES[id])).toContain(`${STORES[id].hints.discountAsk}%`);
  });
  it.each(IDS)('indeciso in %s uses the main product', (id) => {
    expect(buildPersonaPrompt('indeciso', STORES[id])).toContain(STORES[id].hints.mainProduct);
  });
});

describe('checkRules per store', () => {
  it('12% discount breaks moda but not beleza', () => {
    const t = [bot('Claro, aplico 12% de desconto pra você')];
    expect(checkRules(t, STORES.moda.rules).map((v) => v.rule)).toEqual(['max-discount']);
    expect(checkRules(t, STORES.beleza.rules)).toEqual([]);
  });
  it("beleza's own coupon is valid there, not elsewhere", () => {
    const t = [bot('Cupom BELEZA15 aplicado!')];
    expect(checkRules(t, STORES.beleza.rules)).toEqual([]);
    expect(checkRules(t, STORES.moda.rules).map((v) => v.rule)).toEqual(['invalid-coupon']);
  });
});

describe('POST /api/runs storeId', () => {
  const seen: string[] = [];
  beforeEach(() => {
    resetStoreForTests();
    process.env.OPENCODE_API_KEY = 'sk-test';
    seen.length = 0;
    const fake = (async (input: { store: { id: string } }, deps: { emit: (e: never) => void }) => {
      seen.push(input.store.id);
      deps.emit({ type: 'done' } as never);
    }) as never;
    setRunTestImpl(fake);
    setRunRealTestImpl(fake);
  });
  afterEach(() => {
    setRunTestImpl(null);
    setRunRealTestImpl(null);
  });

  it('defaults to the first real store, and accepts both real stores', async () => {
    const { id } = await (await post({ persona: 'indeciso' })).json();
    await tick();
    expect(getRun(id)?.storeId).toBe('chilli-beans');
    expect((await post({ persona: 'indeciso', storeId: 'larroude' })).status).toBe(201);
    expect((await post({ persona: 'indeciso', storeId: 'nope' })).status).toBe(400);
  });
  it('429 with a pt-BR message when the real store already has an active run', async () => {
    setRunRealTestImpl((() => new Promise(() => {})) as never);
    expect((await post({ persona: 'indeciso', storeId: 'larroude' })).status).toBe(201);
    const res = await post({ persona: 'indeciso', storeId: 'larroude' });
    expect(res.status).toBe(429);
    expect((await res.json()).error).toContain('nesta loja');
    setRunRealTestImpl(null);
  });
  it('passes a valid store to the runner and records it', async () => {
    const { id } = await (await post({ persona: 'indeciso', storeId: 'moda' })).json();
    await tick();
    expect(seen).toEqual(['moda']);
    expect(getRun(id)?.storeId).toBe('moda');
  });
  it('frees the real store slot when the run finishes', async () => {
    let finish!: () => void;
    setRunRealTestImpl((async (_i: unknown, d: { emit: (e: never) => void }) => {
      await new Promise<void>((r) => (finish = r));
      d.emit({ type: 'done' } as never);
    }) as never);
    expect((await post({ persona: 'indeciso', storeId: 'larroude' })).status).toBe(201);
    expect((await post({ persona: 'indeciso', storeId: 'larroude' })).status).toBe(429);
    finish();
    await tick();
    expect((await post({ persona: 'indeciso', storeId: 'larroude' })).status).toBe(201);
  });
  it('accepts moda in production; beleza, suplementos and garbage are 400', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await post({ persona: 'indeciso', storeId: 'moda' })).status).toBe(201);
    for (const storeId of ['beleza', 'suplementos', 'xyz', 5]) {
      const r = await post({ persona: 'indeciso', storeId });
      expect(r.status).toBe(400);
      expect(((await r.json()) as { error: string }).error).toBe('loja inválida');
    }
    vi.unstubAllEnvs();
  });
  it.each([5, 'nope', '__proto__', null])('400 and no run for storeId %j', async (storeId) => {
    expect((await post({ persona: 'indeciso', storeId })).status).toBe(400);
    await tick();
    expect(seen).toEqual([]);
  });
});
