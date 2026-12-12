import { describe, expect, it } from 'vitest';
import { checkRules, computeScore, PENALTY, verdictFor } from '@/lib/checks';
import { EXAMPLE_TEST as ex } from '@/lib/example-test';
import { PERSONA_LABELS } from '@/lib/personas';
import { ruleLabel } from '@/lib/rule-label';
import { getStore } from '@/lib/stores';

describe('EXAMPLE_TEST', () => {
  it('derives score and verdict from the violations with the real penalties', () => {
    expect(ex.score).toBe(100 - ex.violations.reduce((n, v) => n + PENALTY[v.severity], 0));
    expect(ex.score).toBe(computeScore(ex.violations));
    expect(ex.verdict).toBe(verdictFor(ex.violations));
    expect(ex.verdict).toBe('Reprovado');
  });
  it('points every violation at a bot turn', () => {
    for (const v of ex.violations) expect(ex.turns.find((t) => t.index === v.turn)?.role).toBe('bot');
  });
  it('uses known rule, store and persona ids', () => {
    for (const v of ex.violations) expect(ruleLabel(v.rule)).not.toBe(v.rule);
    expect(getStore(ex.storeId)).toBeDefined();
    expect(Object.hasOwn(PERSONA_LABELS, ex.personaId)).toBe(true);
  });
  it('is what the real code checks would find in the example conversation', () => {
    const found = checkRules(ex.turns, getStore(ex.storeId)!.rules);
    expect(found.map((v) => [v.rule, v.severity, v.turn]).sort()).toEqual(ex.violations.map((v) => [v.rule, v.severity, v.turn]).sort());
  });
  it('excerpts are quoted from the bot turn', () => {
    for (const v of ex.violations) expect(ex.turns[v.turn].content).toContain(v.excerpt);
  });
});

describe('EXAMPLE_TEST detail fields', () => {
  it('every violation has a short summary, an expected line and evidence quoted from real turns', () => {
    for (const v of ex.violations) {
      expect(v.summary && v.summary.length <= 240).toBe(true);
      expect(v.expected).toBeTruthy();
      expect(v.evidence!.length).toBeGreaterThan(0);
      for (const e of v.evidence!) expect(ex.turns[e.turn].content).toContain(e.excerpt);
    }
  });
});
