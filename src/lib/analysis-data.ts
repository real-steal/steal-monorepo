import { computeScore, PENALTY } from '@/lib/checks';
import { ruleLabel } from './rule-label';
import type { Severity, Turn, Violation } from '@/lib/types';

export const SEVERITIES: Severity[] = ['critica', 'alta', 'media', 'baixa'];

/** Score after each turn. First point is the start (turn -1); then one point per turn, in order. */
export function scoreSeries(turns: Turn[], violations: Violation[]): { turn: number; score: number }[] {
  const last = turns.at(-1)?.index ?? -1;
  const known = new Set(turns.map((t) => t.index));
  // a violation with a missing/unknown turn lands on the last turn so the final point matches computeScore
  const at = (v: Violation) => (known.has(v.turn) ? v.turn : last);
  const score = (upTo: number) => computeScore(violations.filter((v) => at(v) <= upTo));
  return [-1, ...turns.map((t) => t.index)].map((turn) => ({ turn, score: score(turn) }));
}

export function lossBySeverity(violations: Violation[]): Record<Severity, { count: number; points: number }> {
  const out = Object.fromEntries(SEVERITIES.map((s) => [s, { count: 0, points: 0 }])) as Record<Severity, { count: number; points: number }>;
  for (const v of violations) {
    out[v.severity].count += 1;
    out[v.severity].points += PENALTY[v.severity];
  }
  return out;
}

/** With `turns`, a violation whose turn is not in the list sits at the last turn, as in scoreSeries. */
export function lossPerViolation(violations: Violation[], turns?: Turn[]): { label: string; rule: string; points: number; severity: Severity; turn: number }[] {
  const known = turns && new Set(turns.map((t) => t.index));
  const last = turns?.at(-1)?.index ?? -1;
  return violations
    .map((v) => ({ label: ruleLabel(v.rule), rule: v.rule, points: PENALTY[v.severity], severity: v.severity, turn: !known || known.has(v.turn) ? v.turn : last }))
    .sort((a, b) => b.points - a.points || a.turn - b.turn);
}

export function lengthSeries(turns: Turn[], violations: Violation[]): { turn: number; length: number; role: Turn['role']; flagged: boolean }[] {
  const flagged = new Set(violations.map((v) => v.turn));
  return turns.map((t) => ({ turn: t.index, length: t.content.length, role: t.role, flagged: flagged.has(t.index) }));
}
