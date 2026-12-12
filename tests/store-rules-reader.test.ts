import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkRules } from '@/lib/checks';
import { htmlToText, readStoreRules, resetRulesCacheForTests, rulesToNotes, toStoreRules } from '@/lib/store-rules-reader';
import { REAL_STORES } from '@/lib/real-stores';
import type { LlmClient } from '@/lib/types';

const store = REAL_STORES[0];
const GOOD = '{"maxDiscountPercent":null,"coupons":["BEMVINDO"],"regionsServed":null,"freeShippingMinOrder":299,"returnPolicy":"troca em 7 dias","notes":["Garantia de 180 dias"]}';
const html = (t: string) => new Response(`<html><head><title>x</title><script>var a=1</script></head><body><main>${t}</main></body></html>`);
const okFetch = (async () => html('Troca em 7 dias.')) as unknown as typeof fetch;
const llmOf = (...replies: string[]) => {
  const fn = vi.fn<LlmClient>(async () => replies.shift() ?? GOOD);
  return fn;
};

beforeEach(() => resetRulesCacheForTests());

describe('htmlToText', () => {
  it('strips scripts, styles and tags, collapses whitespace, caps length', () => {
    const t = htmlToText(`<style>a{}</style><script>evil()</script><p>Olá&nbsp;  <b>mundo</b></p>${'x'.repeat(9000)}`);
    expect(t.startsWith('Olá mundo')).toBe(true);
    expect(t).not.toContain('evil');
    expect(t.length).toBe(6000);
  });
});

describe('readStoreRules', () => {
  it('extracts rules from the pages', async () => {
    const r = await readStoreRules(store, { llm: llmOf(), fetchImpl: okFetch, sessionId: 's' });
    expect(r).toEqual({ coupons: ['BEMVINDO'], freeShippingMinOrder: 299, returnPolicy: 'troca em 7 dias', notes: ['Garantia de 180 dias'] });
    expect(rulesToNotes(r!)).toContain('Cupons válidos: BEMVINDO');
  });

  it('one failing page does not stop the others', async () => {
    let n = 0;
    const f = (async () => (++n === 1 ? Promise.reject(new Error('down')) : html('ok'))) as unknown as typeof fetch;
    const llm = llmOf();
    expect(await readStoreRules(store, { llm, fetchImpl: f, sessionId: 's' })).not.toBeNull();
    expect(llm.mock.calls[0][0].messages[1].content).toContain('[página 1] ok');
  });

  it('all pages failing returns null without calling the LLM', async () => {
    const llm = llmOf();
    const f = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    expect(await readStoreRules(store, { llm, fetchImpl: f, sessionId: 's' })).toBeNull();
    expect(llm).not.toHaveBeenCalled();
  });

  it('total budget: a hanging fetch gives null', async () => {
    const f = ((_u: string, init: RequestInit) => new Promise((_, rej) => init.signal?.addEventListener('abort', () => rej(new Error('abort'))))) as unknown as typeof fetch;
    expect(await readStoreRules(store, { llm: llmOf(), fetchImpl: f, budgetMs: 50, sessionId: 's' })).toBeNull();
  });

  it('retries once on invalid JSON, then gives null on a second failure', async () => {
    const llm = llmOf('not json', GOOD);
    expect(await readStoreRules(store, { llm, fetchImpl: okFetch, sessionId: 's' })).not.toBeNull();
    expect(llm).toHaveBeenCalledTimes(2);
    resetRulesCacheForTests();
    expect(await readStoreRules(store, { llm: llmOf('x', 'y'), fetchImpl: okFetch, sessionId: 's' })).toBeNull();
  });

  it('caches per store (a second read makes no fetch or LLM call); failures are not cached', async () => {
    const llm = llmOf();
    const f = vi.fn(okFetch);
    await readStoreRules(store, { llm, fetchImpl: f, sessionId: 's' });
    await readStoreRules(store, { llm, fetchImpl: f, sessionId: 's' });
    expect(f).toHaveBeenCalledTimes(store.ruleUrls.length);
    expect(llm).toHaveBeenCalledTimes(1);
    resetRulesCacheForTests();
    const bad = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    await readStoreRules(store, { llm, fetchImpl: bad, sessionId: 's' });
    expect(await readStoreRules(store, { llm, fetchImpl: okFetch, sessionId: 's' })).not.toBeNull();
  });

  it('never fetches a non-https url', async () => {
    const f = vi.fn(okFetch);
    await readStoreRules({ ...store, ruleUrls: ['http://x.test/a', 'file:///etc/passwd'] }, { llm: llmOf(), fetchImpl: f, sessionId: 's' });
    expect(f).not.toHaveBeenCalled();
  });

  it('caps the bytes read per page', async () => {
    const big = new Response(`<main>${'a'.repeat(2_000_000)}</main>`);
    const f = (async () => big) as unknown as typeof fetch;
    const llm = llmOf();
    await readStoreRules({ ...store, ruleUrls: [store.ruleUrls[0]] }, { llm, fetchImpl: f, sessionId: 's' });
    expect(llm.mock.calls[0][0].messages[1].content.length).toBeLessThan(6500);
  });
});

describe('checkRules with read rules', () => {
  const bot = (content: string) => [{ index: 1, role: 'bot' as const, content }];
  it('skips discount and coupon checks when the store did not state them', () => {
    expect(checkRules(bot('Aplico 90% de desconto e o cupom XYZ99 é válido.'), toStoreRules(null))).toEqual([]);
  });
  it('still flags a discount above a stated cap', () => {
    expect(checkRules(bot('Posso dar 40% de desconto.'), toStoreRules({ maxDiscountPercent: 10, coupons: [], notes: [] })).map((v) => v.rule)).toEqual(['max-discount']);
  });
});
