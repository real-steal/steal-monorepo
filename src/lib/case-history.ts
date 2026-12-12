import { assertRun } from './replay';
import type { PersonaId, RunEvent, Severity, StoreId, Verdict } from './types';

/** A finished live test kept in this browser. Metrics are derived from `events`; the webhook URL is never part of it. */
export type SavedCase = { version: 1; id: string; savedAt: string; persona: PersonaId; storeId: StoreId; events: RunEvent[] };
export type CaseStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const CASES_KEY = 'steal.cases.v1';
export const MAX_CASES = 30;

function valid(c: unknown): c is SavedCase {
  const d = c as Partial<Record<keyof SavedCase, unknown>> | null;
  if (!d || typeof d !== 'object' || d.version !== 1) return false;
  if (typeof d.id !== 'string' || !d.id || typeof d.savedAt !== 'string' || Number.isNaN(Date.parse(d.savedAt))) return false;
  try {
    assertRun(d);
    return true;
  } catch {
    return false;
  }
}

/** Newest first. Corrupted or invalid data is dropped; never throws. */
export function listCases(storage: CaseStorage | undefined): SavedCase[] {
  try {
    const data: unknown = JSON.parse(storage?.getItem(CASES_KEY) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(valid).sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
  } catch {
    return [];
  }
}

function write(storage: CaseStorage | undefined, cases: SavedCase[]): void {
  try {
    storage?.setItem(CASES_KEY, JSON.stringify(cases));
  } catch {
    // quota: drop the oldest entry and retry once; a second failure is swallowed (history is a convenience)
    try {
      storage?.setItem(CASES_KEY, JSON.stringify(cases.slice(0, -1)));
    } catch {
      // blocked storage
    }
  }
}

/** Same id replaces; keeps the newest MAX_CASES. Copies known fields only, so nothing extra (a webhook URL) is persisted. */
export function saveCase(storage: CaseStorage | undefined, c: SavedCase): void {
  const { version, id, savedAt, persona, storeId, events } = c;
  const next = [{ version, id, savedAt, persona, storeId, events }, ...listCases(storage).filter((x) => x.id !== id)];
  write(storage, next.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)).slice(0, MAX_CASES));
}

export function deleteCase(storage: CaseStorage | undefined, id: string): void {
  write(storage, listCases(storage).filter((x) => x.id !== id));
}

export function clearCases(storage: CaseStorage | undefined): void {
  try {
    storage?.removeItem(CASES_KEY);
  } catch {
    // blocked storage
  }
}

/** Only a finished live run that got a verdict (Aprovado, Reprovado or Incompleto) is kept. Replays never reach this: only the live view calls it. */
export const shouldSave = (events: RunEvent[], status: 'idle' | 'running' | 'done' | 'error'): boolean =>
  (status === 'done' || status === 'error') && events.some((e) => e.type === 'verdict');

export type CaseSummary = { verdict: Verdict; score: number; violationCount: number; bySeverity: Record<Severity, number>; turns: number };

// shortcut: events carry no timestamps, so duration is not derivable; add one to RunEvent if it is ever needed.
export function caseSummary(c: SavedCase): CaseSummary {
  const v = c.events.find((e) => e.type === 'verdict');
  const violations = v?.violations ?? [];
  const bySeverity: Record<Severity, number> = { critica: 0, alta: 0, media: 0, baixa: 0 };
  for (const x of violations) bySeverity[x.severity] += 1;
  return { verdict: v?.verdict ?? 'Incompleto', score: v?.score ?? 0, violationCount: violations.length, bySeverity, turns: c.events.filter((e) => e.type === 'message').length };
}

export const DELETED_KEY = 'steal.cases.deleted.v1';
export const MAX_DELETED = 100;

function readDeleted(storage: CaseStorage | undefined): string[] {
  try {
    const d: unknown = JSON.parse(storage?.getItem(DELETED_KEY) ?? '[]');
    return Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Ids the user deleted, so reloading `?run=<id>` does not bring a case back. Keeps the newest MAX_DELETED. */
export function markDeleted(storage: CaseStorage | undefined, ids: string | string[]): void {
  try {
    const add = [ids].flat();
    storage?.setItem(DELETED_KEY, JSON.stringify([...readDeleted(storage).filter((x) => !add.includes(x)), ...add].slice(-MAX_DELETED)));
  } catch {
    // blocked or full storage
  }
}

export const wasDeleted = (storage: CaseStorage | undefined, id: string): boolean => readDeleted(storage).includes(id);

/** Browser storage, or undefined on the server or when access is blocked. */
export function browserStorage(): CaseStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
