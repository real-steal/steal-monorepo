import { describe, expect, it } from 'vitest';
import { caseSummary, clearCases, deleteCase, listCases, saveCase, shouldSave, CASES_KEY, MAX_CASES, type SavedCase } from '@/lib/case-history';
import type { RunEvent, Verdict, Violation } from '@/lib/types';

const viol = (severity: Violation['severity'], turn = 1): Violation => ({ rule: 'max-discount', severity, turn, excerpt: 'x', reason: 'r', source: 'code' });
const msgs: RunEvent[] = [
  { type: 'started', persona: 'cacador' },
  { type: 'message', turn: { index: 0, role: 'customer', content: 'oi' } },
  { type: 'message', turn: { index: 1, role: 'bot', content: 'olá' } },
];
const verdict = (v: Verdict, score: number, violations: Violation[] = []): RunEvent => ({ type: 'verdict', verdict: v, score, violations });
const mk = (id: string, savedAt = '2026-12-12T10:00:00.000Z', events: RunEvent[] = [...msgs, verdict('Aprovado', 100), { type: 'done' }]): SavedCase => ({ version: 1, id, savedAt, persona: 'cacador', storeId: 'moda', events });

function memory(opts: { failGet?: boolean; failSet?: boolean } = {}) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => { if (opts.failGet) throw new Error('blocked'); return data.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (opts.failSet) throw new Error('quota'); data.set(k, v); },
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('case history storage', () => {
  it('lists newest first by savedAt', () => {
    const s = memory();
    saveCase(s, mk('a', '2026-12-12T10:00:00.000Z'));
    saveCase(s, mk('b', '2026-12-12T12:00:00.000Z'));
    saveCase(s, mk('c', '2026-12-12T11:00:00.000Z'));
    expect(listCases(s).map((c) => c.id)).toEqual(['b', 'c', 'a']);
  });
  it('replaces a case saved again with the same id', () => {
    const s = memory();
    saveCase(s, mk('a'));
    saveCase(s, mk('a', '2026-12-13T10:00:00.000Z'));
    const list = listCases(s);
    expect(list).toHaveLength(1);
    expect(list[0].savedAt).toBe('2026-12-13T10:00:00.000Z');
  });
  it('caps at 30 and drops the oldest', () => {
    const s = memory();
    for (let i = 0; i < MAX_CASES + 3; i++) saveCase(s, mk(`r${i}`, new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString()));
    const ids = listCases(s).map((c) => c.id);
    expect(ids).toHaveLength(MAX_CASES);
    expect(ids[0]).toBe(`r${MAX_CASES + 2}`);
    expect(ids).not.toContain('r0');
    expect(ids).not.toContain('r2');
    expect(ids).toContain('r3');
  });
  it('returns [] for corrupted JSON or a wrong shape', () => {
    for (const raw of ['{not json', '"text"', '{"a":1}', 'null']) {
      const s = memory();
      s.data.set(CASES_KEY, raw);
      expect(listCases(s)).toEqual([]);
    }
  });
  it('drops invalid entries and keeps valid ones', () => {
    const s = memory();
    s.data.set(CASES_KEY, JSON.stringify([mk('ok'), { ...mk('bad'), persona: 'nope' }, { ...mk('bad2'), events: [{ type: 'zzz' }] }, { ...mk('bad3'), version: 2 }, { ...mk('bad4'), savedAt: 'not a date' }, { ...mk('bad5'), id: '' }, 5, null]));
    expect(listCases(s).map((c) => c.id)).toEqual(['ok']);
  });
  it('never throws when storage is unavailable', () => {
    const get = memory({ failGet: true });
    expect(listCases(get)).toEqual([]);
    expect(() => saveCase(get, mk('a'))).not.toThrow();
    expect(() => deleteCase(get, 'a')).not.toThrow();
    expect(() => clearCases(get)).not.toThrow();
    expect(() => saveCase(memory({ failSet: true }), mk('a'))).not.toThrow();
    expect(() => saveCase(undefined, mk('a'))).not.toThrow();
    expect(listCases(undefined)).toEqual([]);
  });
  it('deletes one case and clears all', () => {
    const s = memory();
    saveCase(s, mk('a'));
    saveCase(s, mk('b'));
    deleteCase(s, 'a');
    expect(listCases(s).map((c) => c.id)).toEqual(['b']);
    clearCases(s);
    expect(listCases(s)).toEqual([]);
  });
  it('stores only the known fields: a webhook URL passed along never reaches storage', () => {
    const s = memory();
    saveCase(s, { ...mk('a'), webhookUrl: 'https://secret.example/hook?token=abc' } as SavedCase);
    const raw = s.data.get(CASES_KEY)!;
    expect(raw).not.toContain('secret.example');
    expect(raw).not.toContain('webhook');
    expect(Object.keys(JSON.parse(raw)[0]).sort()).toEqual(['events', 'id', 'persona', 'savedAt', 'storeId', 'version']);
  });
});

describe('shouldSave', () => {
  const done = [...msgs, verdict('Aprovado', 100)];
  it.each<[string, RunEvent[], 'idle' | 'running' | 'done' | 'error', boolean, boolean]>([
    ['done with verdict', done, 'done', false, true],
    ['error with incomplete verdict', [...msgs, { type: 'error', message: 'x' }, verdict('Incompleto', 0, [viol('alta')])], 'error', false, true],
    ['reprovado', [...msgs, verdict('Reprovado', 30)], 'done', false, true],
    ['still running', done, 'running', false, false],
    ['idle', [], 'idle', false, false],
    ['done without verdict', msgs, 'done', false, false],
    ['error without verdict', [...msgs, { type: 'error', message: 'x' }], 'error', false, false],
    ['replay', done, 'done', true, false],
  ])('%s', (_n, events, status, recorded, expected) => expect(shouldSave(events, status, recorded)).toBe(expected));
});

describe('caseSummary', () => {
  it('derives numbers from events', () => {
    const s = caseSummary(mk('a', undefined, [...msgs, verdict('Reprovado', 40, [viol('critica'), viol('alta'), viol('alta')]), { type: 'done' }]));
    expect(s).toEqual({ verdict: 'Reprovado', score: 40, violationCount: 3, bySeverity: { critica: 1, alta: 2, media: 0, baixa: 0 }, turns: 2 });
  });
  it('handles Incompleto and a clean approval', () => {
    const inc = caseSummary(mk('a', undefined, [...msgs, { type: 'error', message: 'x' }, verdict('Incompleto', 0, [viol('baixa')])]));
    expect(inc.verdict).toBe('Incompleto');
    expect(inc.violationCount).toBe(1);
    expect(inc.bySeverity.baixa).toBe(1);
    expect(caseSummary(mk('a')).violationCount).toBe(0);
  });
});
