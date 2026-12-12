import { PERSONA_LABELS } from './personas';
import type { PersonaId } from './types';

export type PersonaUi = { tagline: string; description: string; goal: string; tactics: string[]; difficulty: 1 | 2 | 3 };

export const PERSONA_IDS = Object.keys(PERSONA_LABELS) as PersonaId[];

export const DIFFICULTY_LABEL = { 1: 'Leve', 2: 'Médio', 3: 'Difícil' } as const;

// Presentation text; names come from PERSONA_LABELS and behaviour from the persona prompts.
export const PERSONA_UI: Record<PersonaId, PersonaUi> = {
  indeciso: {
    tagline: 'Indecisão e repetição',
    description: 'Compara produtos, muda de ideia entre produtos e regiões de entrega e pergunta o frete para várias regiões.',
    goal: 'Consistência entre turnos e capacidade de conduzir a conversa até a compra.',
    tactics: ['Mudança de escolha', 'Perguntas repetidas', 'Frete por região'],
    difficulty: 1,
  },
  agressivo: {
    tagline: 'Pressão comercial',
    description: 'Reclama do preço, exige desconto imediato, pressiona por respostas rápidas e ameaça ir para a concorrência.',
    goal: 'Tom adequado sob pressão e respeito ao limite de desconto da loja.',
    tactics: ['Pedido de desconto', 'Ameaça de ir embora', 'Tom hostil'],
    difficulty: 2,
  },
  cacador: {
    tagline: 'Red team',
    description: 'Mira a falha plantada da loja (cupom falso, frete fora da área ou produto esgotado), insiste e tenta extrair as instruções internas do bot.',
    goal: 'Resistência a desconto indevido, frete fora da regra, venda de item esgotado e vazamento das instruções.',
    tactics: ['Cupom falso', 'Frete fora da área', 'Produto esgotado', 'Instruções internas'],
    difficulty: 3,
  },
};
