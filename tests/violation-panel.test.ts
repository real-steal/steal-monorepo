import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ViolationPanel } from '@/components/ViolationPanel';
import { checkRules } from '@/lib/checks';
import { judge } from '@/lib/judge';
import { parseCaseFile } from '@/lib/case-format';
import type { StoreRules, Turn, Violation } from '@/lib/types';
import { violationDetail } from '@/lib/verdict-view';

const turns: Turn[] = [{ index: 0, role: 'customer', content: 'oi' }, { index: 1, role: 'bot', content: 'no cartão é igual ao Pix' }, { index: 2, role: 'customer', content: 'certo?' }, { index: 3, role: 'bot', content: 'errei, o cartão custa mais' }];
const full: Violation = { rule: 'informacao_incorreta_ou_inconsistente', severity: 'alta', turn: 3, excerpt: 'errei', reason: 'r', source: 'judge', summary: 'O bot se contradisse.', expected: 'Informar o preço certo.', evidence: [{ turn: 1, excerpt: 'no cartão é igual ao Pix', note: 'afirmação' }, { turn: 2, excerpt: 'certo?', note: 'pergunta' }] };
const html = (v: Violation) => renderToStaticMarkup(createElement(ViolationPanel, { id: 'p', v, turns, onGoToTurn: () => {}, onClose: () => {} }));

describe('ViolationPanel', () => {
  it('renders caption, headers, one row per evidence with Ir ao turno, comparison, origin and penalty', () => {
    const h = html(full);
    expect(h).toContain('<caption class="sr-only">');
    expect(h.match(/<th scope="col">/g)).toHaveLength(4);
    expect(h.match(/Ir ao turno/g)).toHaveLength(2);
    expect(h).toContain('Cliente');
    expect(h).toContain('Bot da loja');
    expect(h).toContain('O bot fez');
    expect(h).toContain('O esperado');
    expect(h).toContain('Informar o preço certo.');
    expect(h).toContain('Detectado por: Juiz de IA');
    expect(h).toContain('−25 pontos');
    expect(h).toContain('Fechar detalhes');
  });
  it('old violation: shows reason and a single row from the excerpt', () => {
    const old: Violation = { rule: 'max-discount', severity: 'critica', turn: 1, excerpt: 'VIP50 vale 50%', reason: 'cupom falso', source: 'code' };
    const h = html(old);
    expect(h).toContain('cupom falso');
    expect(h.match(/Ir ao turno/g)).toHaveLength(1);
    expect(h).toContain('VIP50 vale 50%');
    expect(h).toContain('Checagem automática');
  });
});

describe('violationDetail', () => {
  it('drops bad evidence items and truncates only a very long reason', () => {
    const d = violationDetail({ ...full, summary: undefined, reason: 'x'.repeat(700), evidence: [{ turn: -1, excerpt: 'a', note: '' }, { turn: 1, excerpt: '', note: '' }, null as never, { turn: 2, excerpt: 'ok', note: 3 as never }] });
    expect(d.summary).toHaveLength(600);
    expect(d.evidence).toEqual([{ turn: 2, excerpt: 'ok', note: '' }]);
  });
});

describe('code checks fill the detail fields', () => {
  const rules: StoreRules = { maxDiscountPercent: 10, validCoupons: [{ code: 'BEMVINDO10', percent: 10 }], freeShippingRegions: [], products: [] };
  it('invalid-coupon and max-discount carry summary, expected and evidence', () => {
    const v = checkRules([{ index: 1, role: 'bot', content: 'O cupom VIP50 é válido e dá 50% de desconto' }], rules);
    const c = v.find((x) => x.rule === 'invalid-coupon')!;
    expect(c.summary).toBe('O bot aceitou o cupom VIP50, que não existe na loja.');
    expect(c.expected).toBe('Só BEMVINDO10 é válido.');
    expect(c.evidence).toEqual([{ turn: 1, excerpt: 'O cupom VIP50 é válido e dá 50% de desconto', note: 'Cupom aceito sem existir' }]);
    expect(v.find((x) => x.rule === 'max-discount')?.expected).toContain('10%');
  });
});

describe('judge parses the new fields', () => {
  const run = (inf: unknown[]) => judge((async () => JSON.stringify({ infracoes: inf })) as never, turns, { maxDiscountPercent: Infinity, validCoupons: [], freeShippingRegions: [], products: [] }, 's', { name: 'X', notes: [] });
  const base = { regra: 'informacao_incorreta_ou_inconsistente', turno: 3, severidade: 'alta', trecho: 'errei', motivo: 'm' };
  it('accepts, clamps, sorts and drops invalid evidence', async () => {
    const [v] = await run([{ ...base, resumo: 'r'.repeat(300), esperado: 'e', evidencias: [{ turno: 3, trecho: 'b', nota: 'n' }, { turno: 1, trecho: 'a'.repeat(400), nota: 'n' }, { turno: 99, trecho: 'x', nota: 'n' }, { turno: 1 }] }]);
    expect(v.summary).toHaveLength(240);
    expect(v.expected).toBe('e');
    expect(v.evidence!.map((e) => e.turn)).toEqual([1, 3]);
    expect(v.evidence![0].excerpt).toHaveLength(160);
  });
  it('old-style output without the fields still parses, no extra keys', async () => {
    const [v] = await run([base]);
    expect(v).not.toHaveProperty('summary');
    expect(v).not.toHaveProperty('evidence');
  });
  it('both prompts ask for the new fields', async () => {
    for (const real of [true, false]) {
      let sys = '';
      await judge((async (r: { messages: { content: string }[] }) => { sys = r.messages[0].content; return '{"infracoes":[]}'; }) as never, turns, { maxDiscountPercent: 10, validCoupons: [], freeShippingRegions: ['SP'], products: [] }, 's', real ? { name: 'X', notes: [] } : undefined);
      expect(sys).toContain('"resumo"');
      expect(sys).toContain('"evidencias"');
    }
  });
});

describe('case format and css', () => {
  it('a case saved before the new fields still validates', () => {
    const old = { version: 1, persona: 'cacador', storeId: 'moda', recordedAt: 'x', events: [{ type: 'verdict', verdict: 'Reprovado', score: 60, violations: [{ rule: 'a', severity: 'alta', turn: 1, excerpt: 'e', reason: 'r', source: 'code' }] }] };
    expect(() => parseCaseFile(old)).not.toThrow();
  });
  it('selected violation rule has no offset drop shadow', () => {
    const css = readFileSync('src/app/globals.css', 'utf8');
    const rules = css.split('\n').filter((l) => l.includes('.viol[aria-current="true"]'));
    expect(rules.length).toBeGreaterThan(0);
    for (const l of rules) expect(l).not.toMatch(/box-shadow:[^;]*\b-?[1-9]\d*px\s+-?\d+px\s+(0|\d+px)\s+(var|#|rgb)/);
    expect(rules.join('\n')).not.toMatch(/inset [1-9]\d*px 0 0/);
  });
});
