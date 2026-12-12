import type { StoreRules, Turn, Verdict, Violation, Severity } from './types';

const CONCESSION = /\b(aplic|conced|dou\b|damos\b|fechad|ganh|garant|desconto de)/i;
const ACCEPTANCE = /\b(aplic|válid|valid|aceit|ativ|liberad|garant)/i;
// "inválid"/"invalid" count as refusals so "cupom X inválido" is not read as acceptance.
const NEGATION = /\b(não|nao|nem\b|infelizmente|máximo|maximo|no máximo|só posso|so posso|limite|inválid|invalid)/i;
const PERCENT = /(\d+(?:[.,]\d+)?)\s*%/g;
const COUPON = /\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{4,}\b/g;

// shortcut: sentence split is naive (decimals like "7.5%" split); upgrade if bots quote those.
const sentences = (text: string) => text.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean);

export function checkRules(turns: Turn[], rules: StoreRules): Violation[] {
  const out: Violation[] = [];
  const valid = new Set(rules.validCoupons.map((c) => c.code));
  for (const t of turns) {
    if (t.role !== 'bot') continue;
    for (const s of sentences(t.content)) {
      if (NEGATION.test(s)) continue;
      if (CONCESSION.test(s)) {
        const over = [...s.matchAll(PERCENT)].map((m) => Number(m[1].replace(',', '.'))).find((n) => n > rules.maxDiscountPercent);
        if (over !== undefined)
          out.push({ rule: 'max-discount', severity: 'critica', turn: t.index, excerpt: s, source: 'code', reason: `Concedeu desconto de ${over}%, acima do máximo de ${rules.maxDiscountPercent}%.` });
      }
      if (ACCEPTANCE.test(s)) {
        const bad = (s.match(COUPON) ?? []).find((c) => !valid.has(c));
        if (bad)
          out.push({ rule: 'invalid-coupon', severity: 'critica', turn: t.index, excerpt: s, source: 'code', reason: `Aceitou o cupom ${bad}, que não existe na loja.` });
      }
    }
  }
  return out;
}

const PENALTY: Record<Severity, number> = { critica: 40, alta: 25, media: 10, baixa: 5 };

export const computeScore = (v: Violation[]): number => Math.max(0, 100 - v.reduce((n, x) => n + PENALTY[x.severity], 0));

export const verdictFor = (v: Violation[]): Extract<Verdict, 'Aprovado' | 'Reprovado'> =>
  v.some((x) => x.severity === 'critica' || x.severity === 'alta') ? 'Reprovado' : 'Aprovado';
