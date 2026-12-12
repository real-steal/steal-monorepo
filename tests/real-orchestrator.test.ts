import { describe, expect, it, vi } from 'vitest';
import { runRealTest } from '@/lib/real-orchestrator';
import { REAL_STORES } from '@/lib/real-stores';
import { buildRealPersonaPrompt } from '@/lib/personas';
import type { WidgetClient } from '@/lib/widget-client';
import type { LlmClient, RunEvent } from '@/lib/types';

const store = REAL_STORES[0];
const abortErr = () => new DOMException('aborted', 'AbortError');

function setup(opts: { readRules?: () => Promise<import('@/lib/types').ReadRules | null>; send?: WidgetClient['send']; llm?: LlmClient; connect?: () => Promise<WidgetClient>; maxExchanges?: number } = {}) {
  const events: RunEvent[] = [];
  const ac = new AbortController();
  const close = vi.fn();
  const client: WidgetClient = { greeting: 'Oi!', send: opts.send ?? (async () => ({ text: 'Claro.', productsShown: 2 })), close };
  const llm: LlmClient = opts.llm ?? (async (req) => (req.model === 'claude-haiku-5-5' ? '{"infracoes":[]}' : 'quero um presente'));
  const run = () => runRealTest({ persona: 'indeciso', store, sessionId: 's' }, { llm, emit: (e) => events.push(e), connect: opts.connect ?? (async () => client), signal: ac.signal, maxExchanges: opts.maxExchanges, readRules: opts.readRules });
  return { events, ac, close, run };
}
const turns = (ev: RunEvent[]) => ev.flatMap((e) => (e.type === 'message' ? [e.turn] : []));

describe('runRealTest', () => {
  it('runs up to 6 exchanges, suffixes products, notices the greeting, closes the socket', async () => {
    const t = setup();
    const r = await t.run();
    expect(turns(t.events)).toHaveLength(12);
    expect(turns(t.events)[1].content).toBe('Claro. (mostrou 2 produtos)');
    expect(t.events.some((e) => e.type === 'notice' && e.text.includes('Oi!'))).toBe(true);
    expect(r.verdict).toBe('Aprovado');
    expect(t.events.at(-1)).toEqual({ type: 'done' });
    expect(t.close).toHaveBeenCalled();
  });

  it('abort during a reply: judges what was exchanged so far', async () => {
    let n = 0;
    const t = setup({
      send: (_text, o) => (++n === 1 ? Promise.resolve({ text: 'Oi', productsShown: 0 }) : new Promise((_, rej) => o?.signal?.addEventListener('abort', () => rej(abortErr())))),
    });
    const p = t.run();
    await vi.waitFor(() => expect(n).toBe(2));
    t.ac.abort();
    const r = await p;
    expect(r.verdict).toBe('Aprovado');
    expect(turns(t.events).map((x) => x.role)).toEqual(['customer', 'bot', 'customer']);
    expect(t.events.map((e) => e.type).slice(-2)).toEqual(['verdict', 'done']);
    expect(t.close).toHaveBeenCalled();
  });

  it('abort while idle (persona LLM thinking) stops without waiting for it', async () => {
    let calls = 0;
    const t = setup({
      llm: (req) => (req.model === 'claude-haiku-5-5' ? Promise.resolve('{"infracoes":[]}') : ++calls === 1 ? Promise.resolve('oi') : new Promise(() => {})),
    });
    const p = t.run();
    await vi.waitFor(() => expect(calls).toBe(2));
    t.ac.abort();
    const r = await p;
    expect(r.verdict).toBe('Aprovado');
    expect(turns(t.events)).toHaveLength(2);
  });

  it('abort before any bot reply ends Incompleto with a clear message and no judge call', async () => {
    const llm = vi.fn(async () => 'oi');
    const t = setup({ llm, send: (_t, o) => new Promise((_, rej) => o?.signal?.addEventListener('abort', () => rej(abortErr()))) });
    const p = t.run();
    await vi.waitFor(() => expect(turns(t.events)).toHaveLength(1));
    t.ac.abort();
    const r = await p;
    expect(r.verdict).toBe('Incompleto');
    expect(llm).toHaveBeenCalledTimes(1);
    expect(t.events.find((e) => e.type === 'error')).toMatchObject({ message: expect.stringContaining('antes de o bot') });
    expect(t.events.at(-1)).toEqual({ type: 'done' });
  });

  it('connect failure ends Incompleto without leaking the error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const t = setup({ connect: async () => { throw new Error('secret-boom'); } });
    const r = await t.run();
    expect(r.verdict).toBe('Incompleto');
    expect(JSON.stringify(t.events)).not.toContain('secret-boom');
    spy.mockRestore();
  });

  it('a socket failure mid-chat still judges the replies already received', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let n = 0;
    const t = setup({ send: async () => (++n === 1 ? { text: 'Oi', productsShown: 0 } : Promise.reject(new Error('widget socket closed'))) });
    const r = await t.run();
    expect(r.verdict).toBe('Aprovado');
    expect(t.events.some((e) => e.type === 'notice' && e.text.includes('parou de responder'))).toBe(true);
    spy.mockRestore();
  });

  it('reads rules first: notices, rules event, and a failure continues with generic rules', async () => {
    const ok = setup({ maxExchanges: 1, readRules: async () => ({ coupons: [], returnPolicy: 'troca em 7 dias', notes: [] }) });
    await ok.run();
    expect(ok.events[1]).toEqual({ type: 'notice', text: 'Lendo as regras da loja…' });
    expect(ok.events.some((e) => e.type === 'rules')).toBe(true);
    expect(ok.events.some((e) => e.type === 'notice' && e.text.startsWith('Regras lidas: troca: troca em 7 dias'))).toBe(true);
    const bad = setup({ maxExchanges: 1, readRules: async () => null });
    const r = await bad.run();
    expect(bad.events.some((e) => e.type === 'notice' && e.text.includes('Não consegui ler as regras'))).toBe(true);
    expect(r.verdict).toBe('Aprovado');
  });

  it('a connection that resolves after the stop is closed, and the run explains the interruption', async () => {
    const close = vi.fn();
    let resolve!: (c: WidgetClient) => void;
    const late = new Promise<WidgetClient>((r) => (resolve = r));
    const t = setup({ connect: () => late });
    const p = t.run();
    await Promise.resolve();
    t.ac.abort();
    const r = await p;
    resolve({ greeting: '', send: async () => ({ text: '', productsShown: 0 }), close });
    await Promise.resolve();
    await Promise.resolve();
    expect(close).toHaveBeenCalled();
    expect(r.verdict).toBe('Incompleto');
    expect(t.events.some((e) => e.type === 'notice' && e.text === 'Teste interrompido antes da primeira resposta.')).toBe(true);
  });

  it('caps the bot text at 4000 chars', async () => {
    const t = setup({ maxExchanges: 1, send: async () => ({ text: 'a'.repeat(9000), productsShown: 0 }) });
    await t.run();
    expect(turns(t.events)[1].content).toHaveLength(4000);
  });

  it('asks the persona to write English for an English store', async () => {
    const prompts: string[] = [];
    const events: RunEvent[] = [];
    const client: WidgetClient = { greeting: '', send: async () => ({ text: 'Hi', productsShown: 0 }), close: () => {} };
    const llm: LlmClient = async (req) => {
      prompts.push(req.messages[0].content);
      return req.model === 'claude-haiku-5-5' ? '{"infracoes":[]}' : 'hello';
    };
    await runRealTest({ persona: 'indeciso', store: REAL_STORES[1], sessionId: 's' }, { llm, emit: (e) => events.push(e), connect: async () => client, signal: new AbortController().signal, maxExchanges: 1 });
    expect(prompts[0]).toContain("Write your messages in English, because this store's bot answers in English");
    expect(setupPromptHasNoEnglish()).toBe(true);
  });
});

function setupPromptHasNoEnglish() {
  return !buildRealPersonaPrompt('indeciso', REAL_STORES[0].name, [], REAL_STORES[0].language).includes('Write your messages in English');
}
