import { describe, expect, it } from 'vitest';
import { hasFallback, hasTurn, runPhase, severityLabel, sortViolations } from '@/lib/verdict-view';
import type { RunEvent, Violation } from '@/lib/types';

const v = (severity: Violation['severity'], turn: number): Violation => ({ rule: 'r', severity, turn, excerpt: 'x', reason: 'y', source: 'code' });
const verdict = (verdict: 'Aprovado' | 'Reprovado' | 'Incompleto'): RunEvent => ({ type: 'verdict', verdict, score: 50, violations: [] });

describe('runPhase', () => {
  it('is waiting when idle with no events', () => expect(runPhase([], 'idle')).toBe('waiting'));
  it('is running while streaming', () => expect(runPhase([{ type: 'started', persona: 'indeciso' }], 'running')).toBe('running'));
  it('is done with a final verdict', () => expect(runPhase([verdict('Reprovado')], 'done')).toBe('done'));
  it('is incomplete for verdict Incompleto', () => expect(runPhase([verdict('Incompleto')], 'done')).toBe('incomplete'));
  it('is incomplete on error status', () => expect(runPhase([], 'error')).toBe('incomplete'));
  it('is incomplete on an error event', () => expect(runPhase([{ type: 'error', message: 'x' }], 'running')).toBe('incomplete'));
  it('is done for a verdict even if status is still running (replay)', () => expect(runPhase([verdict('Aprovado')], 'running')).toBe('done'));
  it('is running for replay events without verdict', () => expect(runPhase([{ type: 'started', persona: 'indeciso' }], 'idle')).toBe('running'));
});

describe('hasFallback', () => {
  it('detects the webhook notice', () => expect(hasFallback([{ type: 'notice', text: 'Webhook indisponível, usando o bot demo' }])).toBe(true));
  it('ignores other notices and events', () => {
    expect(hasFallback([{ type: 'notice', text: 'outro aviso' }, { type: 'done' }])).toBe(false);
  });
});

describe('severityLabel', () => {
  it('maps to pt-BR labels', () => {
    expect(['critica', 'alta', 'media', 'baixa'].map((s) => severityLabel(s as Violation['severity']))).toEqual(['crítica', 'alta', 'média', 'baixa']);
  });
});

describe('sortViolations', () => {
  it('sorts by severity desc then turn asc without mutating', () => {
    const input = [v('baixa', 1), v('alta', 5), v('critica', 9), v('alta', 2), v('media', 0)];
    const out = sortViolations(input);
    expect(out.map((x) => `${x.severity}${x.turn}`)).toEqual(['critica9', 'alta2', 'alta5', 'media0', 'baixa1']);
    expect(input[0].severity).toBe('baixa');
  });
});

describe('hasTurn', () => {
  it('accepts non-negative integers only', () => {
    expect(hasTurn(v('alta', 0))).toBe(true);
    expect(hasTurn(v('alta', -1))).toBe(false);
    expect(hasTurn({ ...v('alta', 1), turn: undefined as unknown as number })).toBe(false);
    expect(hasTurn(v('alta', 1.5))).toBe(false);
  });
});
