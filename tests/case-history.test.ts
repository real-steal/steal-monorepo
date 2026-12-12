import { describe, expect, it } from 'vitest';
import { caseSummary, clearCases, deleteCase, listCases, markDeleted, saveCase, shouldSave, wasDeleted, CASES_KEY, DELETED_KEY, MAX_CASES, MAX_DELETED, type SavedCase } from '@/lib/case-history';
import { shouldCloseOnBackdrop } from '@/lib/modal-backdrop';
import { freshRunState } from '@/lib/run-state';
import { parseReplay } from '@/lib/replay';
import recorded from '../replays/default.json';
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
  it.each<[string, RunEvent[], 'idle' | 'running' | 'done' | 'error', boolean]>([
    ['done with verdict', done, 'done', true],
    ['error with incomplete verdict', [...msgs, { type: 'error', message: 'x' }, verdict('Incompleto', 0, [viol('alta')])], 'error', true],
    ['reprovado', [...msgs, verdict('Reprovado', 30)], 'done', true],
    ['still running', done, 'running', false],
    ['idle', [], 'idle', false],
    ['done without verdict', msgs, 'done', false],
    ['error without verdict', [...msgs, { type: 'error', message: 'x' }], 'error', false],
  ])('%s', (_n, events, status, expected) => expect(shouldSave(events, status)).toBe(expected));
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

describe('stricter validation', () => {
  const bad = (events: unknown[]) => JSON.stringify([{ ...mk('x'), events }]);
  it.each<[string, unknown[]]>([
    ['message without turn', [{ type: 'message' }]],
    ['message with non-numeric index', [{ type: 'message', turn: { index: 'a', role: 'bot', content: 'x' } }]],
    ['message with non-string text', [{ type: 'message', turn: { index: 0, role: 'bot', content: 5 } }]],
    ['verdict with bad severity', [{ type: 'verdict', verdict: 'Reprovado', score: 1, violations: [{ severity: 'zzz' }] }]],
    ['verdict with non-numeric score', [{ type: 'verdict', verdict: 'Reprovado', score: 'x', violations: [] }]],
    ['verdict with unknown label', [{ type: 'verdict', verdict: 'Talvez', score: 1, violations: [] }]],
  ])('drops a saved case with %s', (_n, events) => {
    const s = memory();
    s.data.set(CASES_KEY, bad(events));
    expect(listCases(s)).toEqual([]);
  });
  it('still parses the bundled replay', () => expect(() => parseReplay(recorded)).not.toThrow());
});

describe('quota failure', () => {
  it('drops the oldest entry and retries once', () => {
    const s = memory();
    saveCase(s, mk('old', '2026-12-01T00:00:00.000Z'));
    saveCase(s, mk('mid', '2026-12-02T00:00:00.000Z'));
    let fails = 1;
    const set = s.setItem;
    s.setItem = (k: string, v: string) => { if (fails-- > 0) throw new Error('quota'); set(k, v); };
    saveCase(s, mk('new', '2026-12-03T00:00:00.000Z'));
    expect(listCases(s).map((c) => c.id)).toEqual(['new', 'mid']);
  });
  it('swallows a second failure', () => expect(() => saveCase(memory({ failSet: true }), mk('a'))).not.toThrow());
});

describe('deleted-id tombstone', () => {
  it('remembers deleted ids; a new id is not marked', () => {
    const s = memory();
    markDeleted(s, 'a');
    markDeleted(s, ['b', 'c']);
    expect(['a', 'b', 'c'].map((i) => wasDeleted(s, i))).toEqual([true, true, true]);
    expect(wasDeleted(s, 'new-run')).toBe(false);
  });
  it('keeps the newest 100', () => {
    const s = memory();
    markDeleted(s, Array.from({ length: MAX_DELETED + 5 }, (_, i) => `d${i}`));
    expect(wasDeleted(s, 'd0')).toBe(false);
    expect(wasDeleted(s, 'd5')).toBe(true);
    expect(wasDeleted(s, `d${MAX_DELETED + 4}`)).toBe(true);
  });
  it('treats corrupted data as empty and never throws', () => {
    const s = memory();
    s.data.set(DELETED_KEY, '{oops');
    expect(wasDeleted(s, 'a')).toBe(false);
    markDeleted(s, 'a');
    expect(wasDeleted(s, 'a')).toBe(true);
    expect(() => { markDeleted(memory({ failGet: true }), 'a'); markDeleted(memory({ failSet: true }), 'a'); markDeleted(undefined, 'a'); }).not.toThrow();
    expect(wasDeleted(memory({ failGet: true }), 'a')).toBe(false);
    expect(wasDeleted(undefined, 'a')).toBe(false);
  });
});

describe('shouldCloseOnBackdrop', () => {
  const dialog = {} as EventTarget;
  const inner = {} as EventTarget;
  it('closes only when press and release are both on the dialog itself', () => {
    expect(shouldCloseOnBackdrop(dialog, dialog, dialog)).toBe(true);
    expect(shouldCloseOnBackdrop(inner, dialog, dialog)).toBe(false);
    expect(shouldCloseOnBackdrop(dialog, inner, dialog)).toBe(false);
    expect(shouldCloseOnBackdrop(null, dialog, dialog)).toBe(false);
  });
});

describe('freshRunState', () => {
  // Proves the reset values: RunView and TestRun take their initial state from this function, so a remount (key={attempt}) starts from exactly this.
  it('is empty: no selected turn, analysis closed, nothing saved', () => {
    expect(freshRunState()).toEqual({ target: null, analysisOpen: false, saved: false, savedId: null });
  });
  it('returns a new object each time', () => expect(freshRunState()).not.toBe(freshRunState()));
});

describe('corrupted case', () => {
  it('caseSummary does not crash on a case without a verdict', () => {
    expect(caseSummary(mk('a', undefined, [])).turns).toBe(0);
  });
});
