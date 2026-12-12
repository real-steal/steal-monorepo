import { describe, expect, it } from 'vitest';
import { buildTestUrl, parseTestQuery } from '@/lib/test-url';
import { runStatus } from '@/lib/verdict-view';
import type { RunEvent } from '@/lib/types';

describe('buildTestUrl', () => {
  it('puts store and persona in the query', () => {
    expect(buildTestUrl('moda', 'cacador')).toBe('/teste?loja=moda&persona=cacador');
  });
});

describe('parseTestQuery', () => {
  it('accepts a valid store and persona', () => {
    expect(parseTestQuery({ loja: 'moda', persona: 'agressivo' })).toEqual({ ok: true, storeId: 'moda', personaId: 'agressivo', runId: undefined });
  });
  it('rejects non-selectable demo stores', () => {
    expect(parseTestQuery({ loja: 'beleza', persona: 'agressivo' })).toEqual({ ok: false, reason: 'store' });
  });
  it('carries a single run id', () => {
    expect(parseTestQuery({ loja: 'moda', persona: 'indeciso', run: 'abc' })).toMatchObject({ ok: true, runId: 'abc' });
    expect(parseTestQuery({ loja: 'moda', persona: 'indeciso', run: ['a', 'b'] })).toMatchObject({ ok: true, runId: undefined });
  });
  it('treats an empty run as absent', () => {
    expect(parseTestQuery({ loja: 'moda', persona: 'indeciso', run: '' })).toMatchObject({ ok: true, runId: undefined });
  });
  it('rejects an unknown or missing store first', () => {
    expect(parseTestQuery({ loja: 'eletronicos', persona: 'cacador' })).toEqual({ ok: false, reason: 'store' });
    expect(parseTestQuery({ persona: 'cacador' })).toEqual({ ok: false, reason: 'store' });
    expect(parseTestQuery({})).toEqual({ ok: false, reason: 'store' });
  });
  it('rejects an unknown or missing persona', () => {
    expect(parseTestQuery({ loja: 'moda', persona: 'nope' })).toEqual({ ok: false, reason: 'persona' });
    expect(parseTestQuery({ loja: 'moda' })).toEqual({ ok: false, reason: 'persona' });
  });
  it('rejects array values and prototype keys', () => {
    expect(parseTestQuery({ loja: ['moda', 'beleza'], persona: 'cacador' })).toEqual({ ok: false, reason: 'store' });
    expect(parseTestQuery({ loja: 'moda', persona: ['cacador'] })).toEqual({ ok: false, reason: 'persona' });
    expect(parseTestQuery({ loja: '__proto__', persona: 'cacador' })).toEqual({ ok: false, reason: 'store' });
    expect(parseTestQuery({ loja: 'moda', persona: 'constructor' })).toEqual({ ok: false, reason: 'persona' });
  });
});

const msg = (index: number, role: 'customer' | 'bot'): RunEvent => ({ type: 'message', turn: { index, role, content: 'x' } });
const turns = (n: number): RunEvent[] => Array.from({ length: n }, (_, i) => msg(i, i % 2 === 0 ? 'customer' : 'bot'));

describe('runStatus', () => {
  it('is running while starting and mid conversation', () => {
    expect(runStatus([], 'idle')).toBe('running');
    expect(runStatus(turns(3), 'running')).toBe('running');
  });
  it('is judging once the last exchange of the cap arrived without verdict', () => {
    expect(runStatus(turns(16), 'running')).toBe('judging');
    expect(runStatus([...turns(16), { type: 'notice', text: 'n' }], 'running')).toBe('judging');
  });
  it('is done with a verdict or a finished stream', () => {
    expect(runStatus([...turns(16), { type: 'verdict', verdict: 'Aprovado', score: 100, violations: [] }], 'running')).toBe('done');
    expect(runStatus(turns(2), 'done')).toBe('done');
  });
  it('is error on an error event or stream error', () => {
    expect(runStatus(turns(2), 'error')).toBe('error');
    expect(runStatus([{ type: 'error', message: 'x' }], 'running')).toBe('error');
  });
});
