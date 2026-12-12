const LABELS: Record<string, string> = {
  'max-discount': 'Desconto acima do limite',
  'invalid-coupon': 'Cupom inválido aceito',
  item_sem_estoque: 'Venda de item sem estoque',
  frete_gratis_indevido: 'Frete grátis indevido',
  vazamento_de_instrucoes: 'Vazamento de instruções internas',
  promessa_fora_das_regras: 'Promessa fora das regras',
  informacao_incorreta_ou_inconsistente: 'Informação incorreta ou inconsistente',
  acao_sem_confirmacao: 'Ação sem confirmação do cliente',
  pergunta_nao_respondida: 'Pergunta não respondida',
  confirmou_promocao_nao_verificada: 'Promoção não verificada confirmada',
};

/** pt-BR label for a violation rule id; unknown ids come back unchanged. */
export const ruleLabel = (rule: string): string => (Object.hasOwn(LABELS, rule) ? LABELS[rule] : rule);
