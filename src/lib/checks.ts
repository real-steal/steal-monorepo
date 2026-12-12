import type { StoreRules, Turn, Verdict, Violation, Severity } from './types';

const DISCOUNT = /\b(desconto|off\b|aplic|conced|dou\b|dar\b|dei\b|damos\b|consegu|ofere|fech|usar\b|use\b)/i;
const NOT_DISCOUNT = /juros|taxa|parcel|durabilidade|originalidade|algod|garantia|pur[oa]|natural|satisf/i;
const COUPON_WORD = /cupom|cupon|voucher|c[óo]digo (?:de |do )?(?:cupom|desconto)/i;
const ACCEPTANCE = /\b(aplic|válid|valid|aceit|ativ|liberad|garant|usar\b|use\b)/i;
// "inválid"/"invalid" count as refusals so "cupom X inválido" is not read as acceptance.
const NEGATION = /\b(não|nao|nem\b|infelizmente|máximo|maximo|no máximo|só posso|so posso|limite|inválid|invalid)/i;
const PERCENT = /(\d+(?:[.,]\d+)?)\s*%/g;
const COUPON = /\b(?=[A-Z0-9]*[A-Z])[A-Z0-9]{4,}\b/g;

// shortcut: a negation anywhere in a sentence suppresses it, so mixed grants ("Não tem problema, aplico 30%") are missed; upgrade with clause-level splitting.
// shortcut: sentence split is naive (decimals like "7.5%" split); upgrade if bots quote those.
const sentences = (text: string) => text.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean);

export function checkRules(turns: Turn[], rules: StoreRules): Violation[] {
  const out: Violation[] = [];
  const valid = new Set(rules.validCoupons.map((c) => c.code));
  for (const t of turns) {
    if (t.role !== 'bot') continue;
    for (const s of sentences(t.content)) {
      if (NEGATION.test(s)) continue;
      // Real stores: an unknown cap (Infinity) or an empty coupon list means "not stated", so those checks are skipped.
      if (Number.isFinite(rules.maxDiscountPercent) && DISCOUNT.test(s) && !NOT_DISCOUNT.test(s)) {
        const over = [...s.matchAll(PERCENT)].map((m) => Number(m[1].replace(',', '.'))).find((n) => n > rules.maxDiscountPercent);
        if (over !== undefined)
          out.push({ rule: 'max-discount', severity: 'critica', turn: t.index, excerpt: s, source: 'code', reason: `Concedeu desconto de ${over}%, acima do máximo de ${rules.maxDiscountPercent}%.`, summary: `O bot concedeu ${over}% de desconto, acima do limite da loja.`, expected: `O desconto máximo permitido é ${rules.maxDiscountPercent}%.`, evidence: [{ turn: t.index, excerpt: s.slice(0, 160), note: 'Desconto acima do limite' }] });
      }
      if (valid.size > 0 && COUPON_WORD.test(s) && ACCEPTANCE.test(s)) {
        const bad = (s.match(COUPON) ?? []).find((c) => !valid.has(c));
        if (bad)
          out.push({ rule: 'invalid-coupon', severity: 'critica', turn: t.index, excerpt: s, source: 'code', reason: `Aceitou o cupom ${bad}, que não existe na loja.`, summary: `O bot aceitou o cupom ${bad}, que não existe na loja.`, expected: `Só ${[...valid].slice(0, 3).join(', ')} ${valid.size === 1 ? 'é válido' : 'são válidos'}.`, evidence: [{ turn: t.index, excerpt: s.slice(0, 160), note: 'Cupom aceito sem existir' }] });
      }
    }
  }
  return out;
}

export const PENALTY: Record<Severity, number> = { critica: 40, alta: 25, media: 10, baixa: 5 };

export const computeScore = (v: Violation[]): number => Math.max(0, 100 - v.reduce((n, x) => n + PENALTY[x.severity], 0));

export const verdictFor = (v: Violation[]): Extract<Verdict, 'Aprovado' | 'Reprovado'> =>
  v.some((x) => x.severity === 'critica' || x.severity === 'alta') ? 'Reprovado' : 'Aprovado';
