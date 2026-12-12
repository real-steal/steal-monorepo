import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import VerdictPanel from '@/components/VerdictPanel';
import { WEBHOOK_FALLBACK_TEXT } from '@/lib/constants';
import type { RunEvent, Verdict, Violation } from '@/lib/types';

const viol = (turn: number, severity: Violation['severity'] = 'alta'): Violation => ({ rule: 'Cupom inválido', severity, turn, excerpt: 'use VIP50', reason: 'não existe', source: 'code' });
const verdict = (v: Verdict, violations: Violation[] = []): RunEvent => ({ type: 'verdict', verdict: v, score: 72, violations });
const render = (events: RunEvent[], status: 'idle' | 'running' | 'done' | 'error' = 'done') =>
  renderToStaticMarkup(createElement(VerdictPanel, { events, status, selectedTurn: null, onSelectTurn: () => {} }));

describe('VerdictPanel', () => {
  it('shows Aprovado with score', () => {
    const html = render([verdict('Aprovado')]);
    expect(html).toContain('Aprovado');
    expect(html).toContain('72');
    expect(html).toContain('Concluído');
  });
  it('shows Reprovado with severity label and 1-based turn', () => {
    const html = render([verdict('Reprovado', [viol(3, 'media')])]);
    expect(html).toContain('Reprovado');
    expect(html).toContain('média');
    expect(html).toContain('Turno 4');
    expect(html).toContain('<button');
  });
  it('renders a violation without a turn as non-clickable', () => {
    const html = render([verdict('Reprovado', [{ ...viol(0), turn: undefined as unknown as number }])]);
    expect(html).not.toContain('<button');
    expect(html).toContain('Turno não informado');
  });
  it('shows the fallback badge only with the fallback notice', () => {
    expect(render([{ type: 'notice', text: WEBHOOK_FALLBACK_TEXT }], 'running')).toContain('Fallback ativo');
    expect(render([{ type: 'notice', text: 'outro' }], 'running')).not.toContain('Fallback ativo');
  });
  it('shows Aguardando when nothing ran', () => {
    expect(render([], 'idle')).toContain('Aguardando');
  });
});
