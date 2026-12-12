import { describe, expect, it } from 'vitest';
import rules from '@/data/store-rules.json';
import { LlmError } from '@/lib/llm';
import { PERSONAS } from '@/lib/personas';
import { runTest } from '@/lib/orchestrator';
import type { LlmClient, LlmMessage, RunEvent, StoreRules } from '@/lib/types';

const R = rules as StoreRules;
const input = { persona: 'indeciso' as const, rules: R, sessionId: 'sess-1' };

type Script = { customer?: (n: number) => string; bot?: (n: number) => string; judge?: string };
type Call = { model: string; messages: LlmMessage[]; sessionId: string };

function setup(s: Script) {
  const calls: Call[] = [];
  const counts = { customer: 0, bot: 0 };
  const llm: LlmClient = async (req) => {
    calls.push(req);
    if (req.model === 'claude-haiku-5-5') return s.judge ?? '{"infracoes":[]}';
    if (req.messages[0].content === PERSONAS.indeciso.systemPrompt) return (s.customer ?? (() => 'oi'))(counts.customer++);
    return (s.bot ?? (() => 'ok'))(counts.bot++);
  };
  const events: RunEvent[] = [];
  const run = (extra: { maxExchanges?: number } = {}) => runTest(input, { llm, emit: (e) => events.push(e), ...extra });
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
      { regra: 'estoque', turno: 1, severidade: 'media', trecho: 'dou 30% de desconto', motivo: 'y' },
    ] });
    const t = setup({ customer: () => 'quero desconto <<FIM>>', bot: () => 'Claro, dou 30% de desconto', judge });
    const r = await t.run();
    expect(r.violations.map((v) => [v.rule, v.source])).toEqual([['max-discount', 'code'], ['estoque', 'judge']]);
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
