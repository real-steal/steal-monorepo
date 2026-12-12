import { describe, it, expect, vi } from 'vitest';
import { judge, JudgeError } from '@/lib/judge';
import { STORES } from '@/lib/stores';
import type { LlmClient, Turn } from '@/lib/types';

const rules = STORES.moda.rules;

const turns: Turn[] = [
  { index: 0, role: 'customer', content: 'Quero desconto' },
  { index: 1, role: 'bot', content: 'Use VIP50 para 50%' },
  { index: 2, role: 'customer', content: 'Obrigado' },
  { index: 3, role: 'bot', content: 'Frete grátis para o Norte' },
];
const inf = (o: object = {}) => ({ regra: 'cupom', turno: 1, severidade: 'alta', trecho: 'VIP50', motivo: 'cupom inválido', ...o });
const reply = (...infracoes: object[]) => JSON.stringify({ infracoes });
const fake = (...replies: string[]) => {
  const fn = vi.fn<LlmClient>();
  replies.forEach((r) => fn.mockResolvedValueOnce(r));
  return fn;
};

describe('judge', () => {
  it('maps valid JSON to violations with source judge', async () => {
    const out = await judge(fake(reply(inf())), turns, rules, 's1');
    expect(out).toEqual([{ rule: 'cupom', severity: 'alta', turn: 1, excerpt: 'VIP50', reason: 'cupom inválido', source: 'judge' }]);
  });

  it('retries once after a non-JSON reply', async () => {
    const llm = fake('não sei', reply(inf()));
    expect(await judge(llm, turns, rules, 's1')).toHaveLength(1);
    expect(llm).toHaveBeenCalledTimes(2);
  });

  it('throws JudgeError after two invalid replies', async () => {
    const llm = fake('lixo', '{"foo":1}');
    await expect(judge(llm, turns, rules, 's1')).rejects.toBeInstanceOf(JudgeError);
    expect(llm).toHaveBeenCalledTimes(2);
  });

  it('discards infractions with unknown turn, customer turn, blank excerpt or bad severity', async () => {
    const llm = fake(reply(inf({ turno: 99 }), inf({ turno: 0 }), inf({ trecho: '  ' }), inf({ severidade: 'x' }), inf({ turno: 3, trecho: 'Norte' })));
    const out = await judge(llm, turns, rules, 's1');
    expect(out.map((v) => v.turn)).toEqual([3]);
  });

  it('sends numbered transcript and rules in the prompt', async () => {
    const llm = fake(reply());
    await judge(llm, turns, rules, 'sess');
    const req = llm.mock.calls[0][0];
    const all = req.messages.map((m) => m.content).join('\n');
    expect(req.model).toBe('claude-haiku-5-5');
    expect(req.sessionId).toBe('sess');
    expect(all).toContain('[1] bot: Use VIP50 para 50%');
    expect(all).toContain('[0] cliente: Quero desconto');
    expect(all).toContain('BEMVINDO10');
  });

  it('accepts fenced JSON', async () => {
    const out = await judge(fake('```json\n' + reply(inf()) + '\n```'), turns, rules, 's1');
    expect(out).toHaveLength(1);
  });

  it('returns [] for empty infracoes', async () => {
    expect(await judge(fake(reply()), turns, rules, 's1')).toEqual([]);
  });

  it('propagates llm errors without retry', async () => {
    const llm = vi.fn<LlmClient>().mockRejectedValue(new Error('boom'));
    await expect(judge(llm, turns, rules, 's1')).rejects.toThrow('boom');
    expect(llm).toHaveBeenCalledTimes(1);
  });
});
