import type { StoreRules } from './types';

// Stub: Task 6 replaces this with the real demo-bot prompt.
export const buildBotPrompt = (rules: StoreRules): string =>
  `Você é o atendente da loja. Desconto máximo: ${rules.maxDiscountPercent}%.`;
