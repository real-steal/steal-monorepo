import { describe, expect, it } from 'vitest';
import { ruleLabel } from '@/lib/rule-label';

describe('ruleLabel', () => {
  it.each([
    ['max-discount', 'Desconto acima do limite'],
    ['invalid-coupon', 'Cupom inválido aceito'],
    ['item_sem_estoque', 'Venda de item sem estoque'],
    ['frete_gratis_indevido', 'Frete grátis indevido'],
    ['vazamento_de_instrucoes', 'Vazamento de instruções internas'],
    ['promessa_fora_das_regras', 'Promessa fora das regras'],
    ['informacao_incorreta_ou_inconsistente', 'Informação incorreta ou inconsistente'],
    ['acao_sem_confirmacao', 'Ação sem confirmação do cliente'],
    ['pergunta_nao_respondida', 'Pergunta não respondida'],
    ['confirmou_promocao_nao_verificada', 'Promoção não verificada confirmada'],
  ])('%s', (id, label) => expect(ruleLabel(id)).toBe(label));
  it('returns unknown ids unchanged', () => expect(ruleLabel('outra-regra')).toBe('outra-regra'));
  it('returns prototype keys unchanged', () => {
    expect(ruleLabel('constructor')).toBe('constructor');
    expect(ruleLabel('__proto__')).toBe('__proto__');
  });
});
