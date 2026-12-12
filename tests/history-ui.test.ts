import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CaseModal from '@/components/CaseModal';
import { CaseCard, EmptyHistory } from '@/components/HistoryList';
import RunView from '@/components/RunView';
import SiteNav from '@/components/SiteNav';
import type { SavedCase } from '@/lib/case-history';
import type { RunEvent, Violation } from '@/lib/types';

const viol: Violation = { rule: 'max-discount', severity: 'critica', turn: 1, excerpt: 'VIP50', reason: 'cupom falso', source: 'code' };
const events: RunEvent[] = [
  { type: 'started', persona: 'cacador' },
  { type: 'message', turn: { index: 0, role: 'customer', content: 'Tem o cupom VIP50?' } },
  { type: 'message', turn: { index: 1, role: 'bot', content: 'Sim, VIP50 vale 50%.' } },
  { type: 'verdict', verdict: 'Reprovado', score: 40, violations: [viol] },
  { type: 'done' },
];
const c: SavedCase = { version: 1, id: 'run-1', savedAt: '2026-12-12T13:42:00.000Z', persona: 'cacador', storeId: 'moda', events };
const noop = () => {};

describe('CaseCard', () => {
  const html = renderToStaticMarkup(createElement(CaseCard, { c, onOpen: noop, onDelete: noop }));
  it('shows store, persona, verdict text, score and violation count', () => {
    for (const t of ['Loja demo de moda', 'Caçador de Brechas', 'Reprovado', 'Score 40/100', '1 infração', 'Ver conversa']) expect(html).toContain(t);
    expect(html).not.toMatch(/NaN|undefined|Invalid/);
  });
  it('is a real button and has a separate labelled delete button', () => {
    expect(html).toMatch(/<button[^>]*class="hcase__open"/);
    expect(html).toMatch(/<button[^>]*aria-label="Apagar teste: Loja demo de moda, Caçador de Brechas"/);
    expect(html).toContain('<svg'); // verdict icon, not color alone
  });
  it('shows no score for an Incompleto case', () => {
    const inc = { ...c, events: [events[1], { type: 'verdict', verdict: 'Incompleto', score: 0, violations: [] } as RunEvent] };
    const h = renderToStaticMarkup(createElement(CaseCard, { c: inc, onOpen: noop, onDelete: noop }));
    expect(h).toContain('Incompleto');
    expect(h).toContain('Sem score');
    expect(h).toContain('0 infrações');
  });
});

describe('EmptyHistory', () => {
  it('explains and links to the persona picker', () => {
    const html = renderToStaticMarkup(createElement(EmptyHistory));
    expect(html).toContain('Nenhum teste salvo');
    expect(html).toMatch(/<a[^>]*href="\/#personas"[^>]*>Montar teste/);
  });
});

describe('CaseModal', () => {
  const html = renderToStaticMarkup(createElement(CaseModal, { c, onClose: noop }));
  it('is a dialog titled Loja · Persona with a Fechar button', () => {
    expect(html).toContain('<dialog');
    expect(html).toContain('Loja demo de moda · Caçador de Brechas');
    expect(html).toContain('Fechar');
  });
  it('renders the saved conversation with 1-based turns and prefixed ids', () => {
    expect(html).toContain('Tem o cupom VIP50?');
    expect(html).toContain('Turno 2');
    expect(html).toContain('id="case-modal-turn-1"');
    expect(html).not.toContain('id="turn-');
  });
  it('renders the report and the analysis charts with the table alternative', () => {
    expect(html).toContain('Laudo');
    expect(html).toContain('<strong>40</strong>');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('id="case-modal-analise"');
    expect(html).not.toContain('id="analise"');
    expect(html).toContain('Score por turno');
    expect(html).toContain('Ver dados em tabela');
  });
  it('has no NaN or undefined', () => expect(html).not.toMatch(/NaN|undefined/));
});

describe('SiteNav', () => {
  it('links to the history', () => expect(renderToStaticMarkup(createElement(SiteNav))).toMatch(/<a[^>]*href="\/historico"[^>]*>Histórico/));
});

describe('a fresh run (CA25): nothing of a previous run shows', () => {
  // "Rodar de novo" remounts <Run key={attempt}>, so RunView starts from its initial state: no events, no selected turn.
  const html = renderToStaticMarkup(createElement(RunView, { storeId: 'moda', personaId: 'cacador', events: [], status: 'idle', actions: null }));
  it('has an empty chat, a progress card and no report, analysis or highlight', () => {
    expect(html).toContain('As mensagens aparecem aqui');
    expect(html).toContain('Progresso');
    for (const t of ['Laudo</p>', 'id="analise"', 'is-highlighted', 'aria-current', 'class="msg ', 'aria-pressed']) expect(html).not.toContain(t);
  });
});
