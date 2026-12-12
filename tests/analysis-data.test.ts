import { describe, expect, it } from 'vitest';
import { computeScore } from '@/lib/checks';
import { lengthSeries, lossBySeverity, lossPerViolation, scoreSeries } from '@/lib/analysis-data';
import type { Severity, Turn, Violation } from '@/lib/types';

const v = (severity: Severity, turn: number, rule = 'r'): Violation => ({ rule, severity, turn, excerpt: '', reason: '', source: 'code' });
const turns = (n: number): Turn[] => Array.from({ length: n }, (_, i) => ({ index: i, role: i % 2 ? 'bot' : 'customer', content: 'x'.repeat(i + 1) }));

describe('scoreSeries', () => {
  it('starts at 100 and has one point per turn after the start', () => {
    expect(scoreSeries(turns(3), [])).toEqual([
      { turn: -1, score: 100 },
      { turn: 0, score: 100 },
      { turn: 1, score: 100 },
      { turn: 2, score: 100 },
    ]);
  });
  it('drops at the turn of the violation and keeps the drop', () => {
    expect(scoreSeries(turns(3), [v('alta', 1)]).map((p) => p.score)).toEqual([100, 100, 75, 75]);
  });
  it('sums several violations on the same turn and across turns', () => {
    expect(scoreSeries(turns(3), [v('media', 1), v('baixa', 1), v('critica', 2)]).map((p) => p.score)).toEqual([100, 100, 85, 45]);
  });
  it('floors at 0', () => {
    expect(scoreSeries(turns(2), [v('critica', 0), v('critica', 0), v('critica', 1)]).map((p) => p.score)).toEqual([100, 20, 0]);
  });
  it('applies a violation outside the turns list at the last turn', () => {
    expect(scoreSeries(turns(2), [v('alta', 9), v('baixa', -1)]).map((p) => p.score)).toEqual([100, 100, 70]);
  });
  it('handles no turns', () => {
    expect(scoreSeries([], [v('alta', 0)])).toEqual([{ turn: -1, score: 75 }]);
  });
  it.each<[string, Violation[]]>([
    ['empty', []],
    ['mixed', [v('critica', 0), v('alta', 1), v('media', 1), v('baixa', 7)]],
    ['floor', [v('critica', 0), v('critica', 1), v('critica', 2), v('alta', 2)]],
  ])('final point equals computeScore (%s)', (_n, vs) => {
    expect(scoreSeries(turns(4), vs).at(-1)!.score).toBe(computeScore(vs));
  });
});

describe('loss data', () => {
  it('groups points by severity', () => {
    const r = lossBySeverity([v('alta', 0), v('alta', 1), v('baixa', 2)]);
    expect(r.alta).toEqual({ count: 2, points: 50 });
    expect(r.baixa).toEqual({ count: 1, points: 5 });
    expect(r.critica).toEqual({ count: 0, points: 0 });
  });
  it('lists each violation by points desc then turn asc', () => {
    const r = lossPerViolation([v('baixa', 0, 'a'), v('alta', 5, 'b'), v('alta', 2, 'c'), v('critica', 9, 'd')]);
    expect(r.map((x) => [x.label, x.points, x.severity])).toEqual([
      ['d', 40, 'critica'],
      ['c', 25, 'alta'],
      ['b', 25, 'alta'],
      ['a', 5, 'baixa'],
    ]);
  });
  it('is empty without violations', () => {
    expect(lossPerViolation([])).toEqual([]);
  });
  it('places an unknown turn at the last turn when turns are given, like scoreSeries', () => {
    expect(lossPerViolation([v('alta', 9), v('baixa', 1)], turns(3)).map((r) => r.turn)).toEqual([2, 1]);
  });
});

describe('lengthSeries', () => {
  it('marks flagged turns and keeps the role', () => {
    expect(lengthSeries(turns(3), [v('alta', 1)])).toEqual([
      { turn: 0, length: 1, role: 'customer', flagged: false },
      { turn: 1, length: 2, role: 'bot', flagged: true },
      { turn: 2, length: 3, role: 'customer', flagged: false },
    ]);
  });
  it('is empty without turns', () => {
    expect(lengthSeries([], [])).toEqual([]);
  });
});
