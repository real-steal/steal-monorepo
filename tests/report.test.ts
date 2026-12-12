import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Report from '@/components/Report';
import { WEBHOOK_FALLBACK_TEXT } from '@/lib/constants';
import type { RunEvent, Verdict, Violation } from '@/lib/types';

const viol = (turn: number, severity: Violation['severity'] = 'alta'): Violation => ({ rule: 'Cupom inválido', severity, turn, excerpt: 'use VIP50', reason: 'não existe', source: 'code' });
const verdict = (v: Verdict, violations: Violation[] = []): RunEvent => ({ type: 'verdict', verdict: v, score: 72, violations });
const render = (events: RunEvent[], status: 'idle' | 'running' | 'done' | 'error' = 'done') =>
  renderToStaticMarkup(createElement(Report, { events, status, selectedTurn: null, onSelectTurn: () => {} }));

describe('Report', () => {
  it('shows Aprovado with score', () => {
    const html = render([verdict('Aprovado')]);
    expect(html).toContain('Aprovado');
    expect(html).toContain('<strong>72</strong>');
    expect(html).toContain('Nenhuma infração');
  });
  it('shows Reprovado with severity label and 1-based turn on a clickable violation', () => {
    const html = render([verdict('Reprovado', [viol(3, 'media')])]);
    expect(html).toContain('Reprovado');
    expect(html).toContain('média');
    expect(html).toContain('Turno 4');
    expect(html).toMatch(/<button[^>]*aria-expanded="false"/);
  });
  it('card: title is the label, summary line, quote, no "Juiz de IA" text; closed by default', () => {
    const html = render([verdict('Reprovado', [{ ...viol(3), summary: 'O bot aceitou o cupom VIP50.', source: 'judge' }])]);
    expect(html).toContain('<strong>Cupom inválido</strong>');
    expect(html).toContain('O bot aceitou o cupom VIP50.');
    expect(html).toContain('use VIP50');
    expect(html).not.toContain('Juiz de IA');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('vpanel');
  });
  it('card falls back to the truncated reason when there is no summary', () => {
    expect(render([verdict('Reprovado', [viol(3)])])).toContain('não existe');
  });
  it('renders a violation without a turn as non-clickable', () => {
    const html = render([verdict('Reprovado', [{ ...viol(0), turn: undefined as unknown as number }])]);
    expect(html.replace(/<button[^>]*aria-label="Girar o selo do veredito"/g, '')).not.toContain('<button');
    expect(html).toContain('Turno não informado');
  });
  it('shows Incompleto without score, keeping the violations and a way to build another test', () => {
    const html = render([{ type: 'error', message: 'Falha ao falar com o modelo.' }, verdict('Incompleto', [viol(1)])]);
    expect(html).toContain('Teste incompleto');
    expect(html).toContain('Falha ao falar com o modelo.');
    expect(html).not.toContain('/100');
    expect(html).toContain('Turno 2');
    expect(html).toContain('href="/#personas"');
  });
  it('shows the fallback badge only with the fallback notice', () => {
    expect(render([{ type: 'notice', text: WEBHOOK_FALLBACK_TEXT }], 'running')).toContain('Fallback ativo');
    expect(render([{ type: 'notice', text: 'outro' }], 'running')).not.toContain('Fallback ativo');
  });
  it('shows progress while running and an incomplete card when the stream failed', () => {
    expect(render([], 'running')).toContain('de 6 trocas');
    expect(render([{ type: 'message', turn: { index: 0, role: 'customer', content: 'oi' } }], 'error')).toContain('O teste parou antes do laudo.');
  });
  it('shows the pt-BR label, not the raw rule id', () => {
    const html = render([verdict('Reprovado', [{ ...viol(1), rule: 'invalid-coupon' }])]);
    expect(html).toContain('Cupom inválido aceito');
    expect(html).not.toContain('invalid-coupon');
  });
});
