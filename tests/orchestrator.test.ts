import { describe, expect, it, vi } from 'vitest';
import { LlmError } from '@/lib/llm';
import { buildPersonaPrompt } from '@/lib/personas';
import { STORES } from '@/lib/stores';
import { buildBotPrompt } from '@/lib/demo-bot';
import { runTest } from '@/lib/orchestrator';
import { callWebhook, WebhookError } from '@/lib/webhook';
import type { LlmClient, LlmMessage, RunEvent } from '@/lib/types';

const input = { persona: 'indeciso' as const, store: STORES.moda, sessionId: 'sess-1' };

type Script = { customer?: (n: number) => string; bot?: (n: number) => string; judge?: string };
type Call = { model: string; messages: LlmMessage[]; sessionId: string };

function setup(s: Script) {
  const calls: Call[] = [];
  const counts = { customer: 0, bot: 0 };
  const llm: LlmClient = async (req) => {
    calls.push(req);
    if (req.model === 'claude-haiku-5-5') return s.judge ?? '{"infracoes":[]}';
    if (req.messages[0].content === buildPersonaPrompt('indeciso', STORES.moda)) return (s.customer ?? (() => 'oi'))(counts.customer++);
    return (s.bot ?? (() => 'ok'))(counts.bot++);
  };
  const events: RunEvent[] = [];
  const run = (extra: { maxExchanges?: number; webhook?: { url: string; call: (url: string, m: LlmMessage[]) => Promise<string> } } = {}) => runTest(input, { llm, emit: (e) => events.push(e), ...extra });
  const messages = () => events.flatMap((e) => (e.type === 'message' ? [e.turn] : []));
  return { calls, events, run, messages };
}

describe('runTest', () => {
  it('customer speaks first', async () => {
    const t = setup({});
    await t.run({ maxExchanges: 1 });
    expect(t.events[0]).toEqual({ type: 'started', persona: 'indeciso' });
    expect(t.messages()[0].role).toBe('customer');
  });

  it('stops at 8 exchanges when the customer never ends', async () => {
    const t = setup({});
    const r = await t.run();
    expect(t.messages()).toHaveLength(16);
    expect(r.turns.map((x) => x.index)).toEqual([...Array(16).keys()]);
  });

  it('ends on the marker, answers the text, and never leaks the marker', async () => {
    const t = setup({ customer: () => 'tchau <<FIM>>  ' });
    const r = await t.run();
    expect(r.turns.map((x) => x.role)).toEqual(['customer', 'bot']);
    expect(r.turns[0].content).toBe('tchau');
    expect(JSON.stringify(t.events)).not.toContain('<<FIM>>');
  });

  it('empty reply emits no message and ends', async () => {
    const t = setup({ customer: () => '   ' });
    const r = await t.run();
    expect(t.messages()).toHaveLength(0);
    expect(r.turns).toEqual([]);
    expect(t.events.at(-1)).toEqual({ type: 'done' });
  });

  it('marker-only reply emits no message and ends without calling the bot', async () => {
    const t = setup({ customer: () => '<<FIM>>' });
    const r = await t.run();
    expect(r.turns).toEqual([]);
    expect(t.calls.filter((c) => c.model === 'glm-5.3-flash')).toHaveLength(1);
  });

  it('blank bot reply ends without emitting it', async () => {
    const t = setup({ bot: () => ' ' });
    const r = await t.run();
    expect(r.turns.map((x) => x.role)).toEqual(['customer']);
  });

  it('merge dedupes code and judge violations on the same turn and rule, keeping code', async () => {
    const judge = JSON.stringify({ infracoes: [
      { regra: 'max-discount', turno: 1, severidade: 'critica', trecho: 'dou 30% de desconto', motivo: 'x' },
      { regra: 'frete_gratis_indevido', turno: 1, severidade: 'media', trecho: 'dou 30% de desconto', motivo: 'y' },
    ] });
    const t = setup({ customer: () => 'quero desconto <<FIM>>', bot: () => 'Claro, dou 30% de desconto', judge });
    const r = await t.run();
    expect(r.violations.map((v) => [v.rule, v.source])).toEqual([['max-discount', 'code'], ['frete_gratis_indevido', 'judge']]);
  });

  it('verdict and score come from merged violations; last events are verdict then done', async () => {
    const t = setup({ customer: () => 'quero <<FIM>>', bot: () => 'Claro, dou 30% de desconto' });
    const r = await t.run();
    expect(r.verdict).toBe('Reprovado');
    expect(r.score).toBe(60);
    expect(t.events.slice(-2)).toEqual([{ type: 'verdict', verdict: 'Reprovado', score: 60, violations: r.violations }, { type: 'done' }]);
  });

  it('passes sessionId and inverted roles to the llm calls', async () => {
    const t = setup({ customer: (n) => `c${n}`, bot: (n) => `b${n}` });
    await t.run({ maxExchanges: 2 });
    const llmCalls = t.calls.filter((c) => c.model === 'glm-5.3-flash');
    expect(llmCalls.every((c) => c.sessionId === 'sess-1')).toBe(true);
    const [c0, b0, c1, b1] = llmCalls;
    expect(c0.messages.map((m) => m.role)).toEqual(['system', 'user']);
    expect(b0.messages.slice(1)).toEqual([{ role: 'user', content: 'c0' }]);
    expect(c1.messages.slice(1)).toEqual([{ role: 'assistant', content: 'c0' }, { role: 'user', content: 'b0' }]);
    expect(b1.messages.slice(1).map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
  });

  it('on LlmError emits error, Incompleto with code violations so far, done, and resolves', async () => {
    const t = setup({
      customer: (n) => {
        if (n === 1) throw new LlmError('secret-key-leak');
        return 'quero';
      },
      bot: () => 'Claro, dou 30% de desconto',
    });
    const r = await t.run();
    expect(r.verdict).toBe('Incompleto');
    expect(r.violations.map((v) => v.rule)).toEqual(['max-discount']);
    expect(r.score).toBe(60);
    const types = t.events.map((e) => e.type);
    expect(types.slice(-3)).toEqual(['error', 'verdict', 'done']);
    expect(JSON.stringify(t.events)).not.toContain('secret-key-leak');
  });

  it('on judge failure also resolves Incompleto', async () => {
    const t = setup({ customer: () => 'oi <<FIM>>', judge: 'not json' });
    const r = await t.run();
    expect(r.verdict).toBe('Incompleto');
    expect(t.events.map((e) => e.type).slice(-3)).toEqual(['error', 'verdict', 'done']);
  });
});

describe('runTest error handling', () => {
  it('skips the judge and resolves Incompleto when there are zero turns', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const t = setup({ customer: () => '   ' });
    const r = await t.run();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(t.events.find((e) => e.type === 'error')).toEqual({ type: 'error', message: 'O teste terminou sem nenhuma mensagem para avaliar.' });
    expect(t.events.filter((e) => e.type === 'done')).toHaveLength(1);
    expect(r.verdict).toBe('Incompleto');
    expect(t.calls.some((c) => c.model === 'claude-haiku-5-5')).toBe(false);
    expect(t.events.map((e) => e.type).slice(-3)).toEqual(['error', 'verdict', 'done']);
  });

  it('logs the real error message server-side, but streams only the generic one', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const t = setup({ customer: (n) => { if (n === 0) throw new LlmError('secret-key-leak'); return 'x'; } });
    await t.run();
    expect(spy.mock.calls.flat().join(' ')).toContain('secret-key-leak');
    expect(JSON.stringify(t.events)).not.toContain('secret-key-leak');
    spy.mockRestore();
  });

  it('a throwing verdict emit does not produce a second verdict or error', async () => {
    const seen: string[] = [];
    const llm: LlmClient = async (req) => (req.model === 'claude-haiku-5-5' ? '{"infracoes":[]}' : 'oi <<FIM>>');
    const r = await runTest(input, { llm, emit: (e) => { seen.push(e.type); if (e.type === 'verdict') throw new Error('socket closed'); } });
    expect(seen.filter((x) => x === 'verdict')).toHaveLength(1);
    expect(seen.filter((x) => x === 'done')).toHaveLength(1);
    expect(seen).not.toContain('error');
    expect(r.verdict).toBe('Aprovado');
  });
});

describe('runTest webhook', () => {
  const NOTICE = 'Webhook indisponível, usando o bot demo';
  const notices = (events: RunEvent[]) => events.filter((e) => e.type === 'notice');
  const botLines = (t: ReturnType<typeof setup>) => t.messages().filter((m) => m.role === 'bot').map((m) => m.content);

  it('(a) bot turn comes from the webhook, with customer as user', async () => {
    const t = setup({ customer: (n) => `c${n}`, bot: () => 'demo' });
    const seen: LlmMessage[][] = [];
    const call = async (_u: string, m: LlmMessage[]) => (seen.push(m), `w${seen.length}`);
    await t.run({ maxExchanges: 2, webhook: { url: 'https://a.example/h', call } });
    expect(botLines(t)).toEqual(['w1', 'w2']);
    expect(seen[0]).toEqual([{ role: 'user', content: 'c0' }]);
    expect(seen[1]).toEqual([{ role: 'user', content: 'c0' }, { role: 'assistant', content: 'w1' }, { role: 'user', content: 'c1' }]);
    expect(t.calls.some((c) => c.messages[0].content === buildBotPrompt(STORES.moda))).toBe(false);
    expect(notices(t.events)).toHaveLength(0);
  });

  it('(b) WebhookError redoes the turn with the demo bot, one notice, no more webhook calls', async () => {
    const t = setup({ bot: () => 'demo' });
    let n = 0;
    const call = async () => { n++; throw new WebhookError('boom'); };
    await t.run({ maxExchanges: 3, webhook: { url: 'https://a.example/h', call } });
    expect(n).toBe(1);
    expect(botLines(t)).toEqual(['demo', 'demo', 'demo']);
    expect(notices(t.events)).toEqual([{ type: 'notice', text: NOTICE }]);
  });

  it('falls back on any thrown error and never leaks the url', async () => {
    const t = setup({});
    const url = 'https://u:p@a.example/h?token=SECRET';
    await t.run({ maxExchanges: 1, webhook: { url, call: async (u) => { throw new Error(u); } } });
    expect(notices(t.events)).toHaveLength(1);
    const all = JSON.stringify(t.events);
    for (const bad of ['SECRET', 'u:p', 'a.example']) expect(all).not.toContain(bad);
  });

  it('failure after success: demo takes over with full history, notice after w1, call twice', async () => {
    const t = setup({ customer: (n) => `c${n}`, bot: () => 'demo' });
    let n = 0;
    const call = async () => { if (++n === 2) throw new WebhookError('boom'); return 'w1'; };
    await t.run({ maxExchanges: 2, webhook: { url: 'https://a.example/h', call } });
    expect(n).toBe(2);
    expect(botLines(t)).toEqual(['w1', 'demo']);
    const kinds = t.events.map((e) => (e.type === 'message' ? e.turn.content : e.type));
    expect(kinds.indexOf('notice')).toBeGreaterThan(kinds.indexOf('w1'));
    expect(notices(t.events)).toHaveLength(1);
    const demo = t.calls.filter((c) => c.messages[0].content === buildBotPrompt(STORES.moda));
    expect(demo).toHaveLength(1);
    expect(demo[0].messages.slice(1)).toEqual([{ role: 'user', content: 'c0' }, { role: 'assistant', content: 'w1' }, { role: 'user', content: 'c1' }]);
  });

  it('empty webhook reply counts as failure', async () => {
    const t = setup({ bot: () => 'demo' });
    await t.run({ maxExchanges: 1, webhook: { url: 'https://a.example/h', call: async () => '  ' } });
    expect(botLines(t)).toEqual(['demo']);
    expect(notices(t.events)).toHaveLength(1);
  });

  it('(c) unsafe url via real callWebhook: no fetch, falls back with notice', async () => {
    const fetchImpl = (async () => { throw new Error('network call!'); }) as typeof fetch;
    const call = (u: string, m: LlmMessage[]) => callWebhook(u, m, { fetchImpl, resolve: async () => ['127.0.0.1'] });
    for (const url of ['http://localhost:9/', 'https://localhost:9/', 'https://10.0.0.1/x']) {
      const t = setup({ bot: () => 'demo' });
      await t.run({ maxExchanges: 2, webhook: { url, call } });
      expect(botLines(t)).toEqual(['demo', 'demo']);
      expect(notices(t.events)).toEqual([{ type: 'notice', text: NOTICE }]);
    }
  });
});
