import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Analysis from '@/components/Analysis';
import type { Turn, Violation } from '@/lib/types';

const turns: Turn[] = [
  { index: 0, role: 'customer', content: 'Quero um desconto' },
  { index: 1, role: 'bot', content: 'Dou 90% para você, use o cupom FAKE99' },
  { index: 2, role: 'customer', content: 'Obrigado' },
  { index: 3, role: 'bot', content: 'Por nada' },
];
const viols: Violation[] = [
  { rule: 'Desconto acima do limite', severity: 'critica', turn: 1, excerpt: '90%', reason: 'r', source: 'code' },
  { rule: 'Cupom inválido', severity: 'alta', turn: 1, excerpt: 'FAKE99', reason: 'r', source: 'code' },
];
const render = (t: Turn[], v: Violation[]) => renderToStaticMarkup(createElement(Analysis, { turns: t, violations: v }));
const bad = (html: string) => expect(html).not.toMatch(/NaN|undefined|Infinity/);

describe('Analysis', () => {
  it('renders three captioned figures, each with a table alternative', () => {
    const html = render(turns, viols);
    expect(html.match(/<figure/g)).toHaveLength(3);
    expect(html.match(/<figcaption>/g)).toHaveLength(3);
    expect(html.match(/<table>/g)).toHaveLength(3);
    expect(html).toContain('Desconto acima do limite');
    expect(html).toContain('Terminou em 35');
    expect(html).toMatch(/<details[^>]*class="analysis"/);
    expect(html).not.toMatch(/<details[^>]*class="analysis"[^>]*\sopen/);
    bad(html);
  });
  it('pins the score and length table cells', () => {
    const html = render(turns, viols);
    const rows = (n: number) => [...html.split('<table>')[n].matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[dh]>(.*?)<\/t[dh]>/g)].map((c) => c[1]));
    expect(rows(1).slice(1)).toEqual([['Início', '100', '0'], ['Turno 1', '100', '0'], ['Turno 2', '35', '2'], ['Turno 3', '35', '0'], ['Turno 4', '35', '0']]);
    expect(rows(3).slice(1)).toEqual([['T1', 'cliente', '17', 'Não'], ['T2', 'bot', '37', 'Sim'], ['T3', 'cliente', '8', 'Não'], ['T4', 'bot', '8', 'Não']]);
  });
  it('shows an empty state for zero violations, with no broken numbers', () => {
    const html = render(turns, []);
    expect(html).toContain('Nenhum ponto perdido');
    expect(html).toContain('Terminou em 100');
    bad(html);
  });
  it('survives a single turn and no turns', () => {
    bad(render([turns[0]], []));
    bad(render([turns[1]], [viols[0]]));
    bad(render([], []));
    bad(render([], viols));
  });
});
