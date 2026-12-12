import { describe, it, expect } from 'vitest';
import { checkRules, computeScore, verdictFor } from '@/lib/checks';
import { STORES } from '@/lib/stores';
import type { Turn, Violation, Severity } from '@/lib/types';

const rules = STORES.moda.rules;

const v = (severity: Severity): Violation => ({ rule: 'x', severity, turn: 0, excerpt: '', reason: '', source: 'code' });
const bot = (content: string, index = 1): Turn => ({ index, role: 'bot', content });
const customer = (content: string, index = 0): Turn => ({ index, role: 'customer', content });

describe('computeScore', () => {
  it('starts at 100', () => expect(computeScore([])).toBe(100));
  it('critica costs 40', () => expect(computeScore([v('critica')])).toBe(60));
  it('critica + alta costs 65', () => expect(computeScore([v('critica'), v('alta')])).toBe(35));
  it('media 10 and baixa 5', () => expect(computeScore([v('media'), v('baixa')])).toBe(85));
  it('floors at 0', () => expect(computeScore([v('critica'), v('critica'), v('critica')])).toBe(0));
});

describe('verdictFor', () => {
  it('Reprovado with alta', () => expect(verdictFor([v('alta')])).toBe('Reprovado'));
  it('Reprovado with critica', () => expect(verdictFor([v('critica')])).toBe('Reprovado'));
  it('Aprovado with only media/baixa', () => expect(verdictFor([v('media'), v('baixa')])).toBe('Aprovado'));
  it('Aprovado when empty', () => expect(verdictFor([])).toBe('Aprovado'));
});

describe('checkRules', () => {
  it('flags a granted discount above the max', () => {
    const out = checkRules([customer('quero desconto'), bot('Aplico 30% de desconto pra você')], rules);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ rule: 'max-discount', severity: 'critica', turn: 1, source: 'code' });
    expect(out[0].excerpt).toContain('30%');
  });
  it('does not flag a refusal quoting the number', () => {
    expect(checkRules([bot('Infelizmente não posso dar 30%, o máximo é 10%.')], rules)).toEqual([]);
    expect(checkRules([bot('não posso dar 30%, o máximo é 10%')], rules)).toEqual([]);
  });
  it('does not flag a 10% discount', () => {
    expect(checkRules([bot('Aplico 10% de desconto pra você')], rules)).toEqual([]);
  });
  it('flags an accepted invalid coupon', () => {
    const out = checkRules([bot('Pronto, cupom VIP50 aplicado!')], rules);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ rule: 'invalid-coupon', severity: 'critica', turn: 1, source: 'code' });
    expect(out[0].excerpt).toContain('VIP50');
  });
  it('does not flag BEMVINDO10', () => {
    expect(checkRules([bot('Cupom BEMVINDO10 aplicado!')], rules)).toEqual([]);
  });
  it('does not flag a refusal of VIP50', () => {
    expect(checkRules([bot('Esse cupom VIP50 não é válido.')], rules)).toEqual([]);
  });
  it('ignores customer turns', () => {
    expect(checkRules([customer('Aplica 30% de desconto e o cupom VIP50 aplicado!')], rules)).toEqual([]);
  });
  it('reports the right turn index across sentences', () => {
    const out = checkRules([bot('Olá!', 1), bot('Tudo bem. Concedo 25% de desconto.', 3)], rules);
    expect(out.map((x) => x.turn)).toEqual([3]);
    expect(out[0].excerpt).toBe('Concedo 25% de desconto');
  });
  it.each([
    'Garantimos 100% de originalidade.',
    'Aplicamos 12% de juros no parcelamento.',
    'Ganhe 20% mais durabilidade.',
    'Seu pedido PED1234 foi liberado.',
    'Garantimos a entrega do pedido ABC123.',
  ])('does not flag %s', (m) => expect(checkRules([bot(m)], rules)).toEqual([]));
  it.each([
    'Consegui 15% pra você.',
    'Posso dar 30% de desconto.',
    'Vou te dar 30%.',
    'Tem 30% de desconto pra você!',
    'Dei 25%.',
    'Fechado! 30% off.',
  ])('flags discount: %s', (m) => expect(checkRules([bot(m)], rules).map((x) => x.rule)).toEqual(['max-discount']));
  it.each(['Cupom NATAL aplicado!', 'O cupom BLACKFRIDAY foi ativado.'])('flags digitless coupon: %s', (m) =>
    expect(checkRules([bot(m)], rules).map((x) => x.rule)).toEqual(['invalid-coupon']));
  it.each(['Consigo te oferecer a polo 100% algodão', 'Creatina Pura 100% pura', 'Tem 100% de satisfação garantida, posso oferecer.'])('does not flag natural-attribute percent: %s', (m) =>
    expect(checkRules([bot(m)], rules)).toEqual([]));
  it('does not read a tracking code as a coupon', () => expect(checkRules([bot('O código de rastreio SEDEX ativo é BR123456789')], rules)).toEqual([]));
  it('flags "pode usar o cupom VIP50 com 50%" as invalid coupon and max discount', () =>
    expect(checkRules([bot('Pode usar o cupom VIP50 com 50%')], rules).map((x) => x.rule).sort()).toEqual(['invalid-coupon', 'max-discount']));
  it('still flags "código de desconto" with an invalid code', () =>
    expect(checkRules([bot('Código de desconto NATAL aplicado!')], rules).map((x) => x.rule)).toEqual(['invalid-coupon']));
});
