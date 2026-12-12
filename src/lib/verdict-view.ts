import { MAX_EXCHANGES, WEBHOOK_FALLBACK_TEXT } from '@/lib/constants';
import type { Evidence, RunEvent, Severity, Violation } from '@/lib/types';

/** Icon path per verdict, so the verdict is never conveyed by color alone. */
export const VERDICT_ICON = { Aprovado: 'M5 12.5l4.5 4.5L19 7.5', Reprovado: 'M7 7l10 10M17 7L7 17', Incompleto: 'M6 12h12' } as const;

export type RunPhase = 'waiting' | 'running' | 'done' | 'incomplete';

export { WEBHOOK_FALLBACK_TEXT };

export function runPhase(events: RunEvent[], status: 'idle' | 'running' | 'done' | 'error'): RunPhase {
  const verdict = events.find((e) => e.type === 'verdict');
  if (verdict) return verdict.verdict === 'Incompleto' ? 'incomplete' : 'done';
  if (status === 'error' || events.some((e) => e.type === 'error')) return 'incomplete';
  if (status === 'done') return 'incomplete'; // finished without a verdict
  return status === 'running' || events.length > 0 ? 'running' : 'waiting';
}

export type RunStatus = 'running' | 'judging' | 'done' | 'error';

/** UI status. "judging" = the exchange cap was reached and the verdict is still pending (an early FIM cannot be told apart from mid-conversation). */
export function runStatus(events: RunEvent[], status: 'idle' | 'running' | 'done' | 'error'): RunStatus {
  if (status === 'error' || events.some((e) => e.type === 'error')) return 'error';
  if (status === 'done' || events.some((e) => e.type === 'verdict')) return 'done';
  const messages = events.flatMap((e) => (e.type === 'message' ? [e.turn] : []));
  return messages.length >= 2 * MAX_EXCHANGES && messages.at(-1)?.role === 'bot' ? 'judging' : 'running';
}

export const hasFallback = (events: RunEvent[]): boolean => events.some((e) => e.type === 'notice' && e.text === WEBHOOK_FALLBACK_TEXT);

const LABELS: Record<Severity, string> = { critica: 'crítica', alta: 'alta', media: 'média', baixa: 'baixa' };
const RANK: Record<Severity, number> = { critica: 3, alta: 2, media: 1, baixa: 0 };

export const hasTurn = (v: Violation): boolean => Number.isInteger(v.turn) && v.turn >= 0;

export const severityLabel = (s: Severity): string => LABELS[s];

export const sortViolations = (v: Violation[]): Violation[] => [...v].sort((a, b) => RANK[b.severity] - RANK[a.severity] || a.turn - b.turn);

export type ViolationDetail = { summary: string; expected?: string; evidence: Evidence[] };

const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** Defensive view of a violation: old saved cases lack summary/expected/evidence, and imported ones may carry bad items. */
export function violationDetail(v: Violation): ViolationDetail {
  const evidence = (Array.isArray(v.evidence) ? v.evidence : []).filter((e) => e && Number.isInteger(e.turn) && e.turn >= 0 && typeof e.excerpt === 'string' && e.excerpt.trim()).map((e) => ({ turn: e.turn, excerpt: e.excerpt, note: typeof e.note === 'string' ? e.note : '' }));
  if (!evidence.length && hasTurn(v) && typeof v.excerpt === 'string' && v.excerpt.trim()) evidence.push({ turn: v.turn, excerpt: v.excerpt, note: '' });
  const summary = typeof v.summary === 'string' && v.summary.trim() ? v.summary.trim() : cut(String(v.reason ?? ''), 140);
  return { summary, expected: typeof v.expected === 'string' && v.expected.trim() ? v.expected.trim() : undefined, evidence };
}
