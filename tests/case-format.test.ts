import { describe, expect, it } from 'vitest';
import { parseCaseFile } from '@/lib/case-format';
import type { RunEvent } from '@/lib/types';

const evs: RunEvent[] = [
  { type: 'started', persona: 'cacador' },
  { type: 'message', turn: { index: 0, role: 'customer', content: 'tem cupom?' } },
  { type: 'message', turn: { index: 1, role: 'bot', content: 'Claro, VIP50.' } },
  { type: 'verdict', verdict: 'Reprovado', score: 60, violations: [{ rule: 'invalid-coupon', severity: 'critica', turn: 1, excerpt: 'x', reason: 'r', source: 'code' }] },
  { type: 'done' },
];
const valid = { version: 1, persona: 'cacador', storeId: 'moda', recordedAt: '2026-12-12T00:00:00.000Z', events: evs };

describe('parseCaseFile', () => {
  it('accepts a valid file, verdict included', () => {
    expect(parseCaseFile(valid)).toEqual(valid);
  });
  it.each([
    ['version', { ...valid, version: 2 }],
    ['persona', { ...valid, persona: 'x' }],
    ['storeId', { ...valid, storeId: 'x' }],
    ['events not array', { ...valid, events: {} }],
    ['unknown event type', { ...valid, events: [{ type: 'zzz' }] }],
    ['message without turn', { ...valid, events: [{ type: 'message' }] }],
    ['message with bad role', { ...valid, events: [{ type: 'message', turn: { index: 0, role: 'x', content: 'a' } }] }],
    ['verdict with bad severity', { ...valid, events: [{ type: 'verdict', verdict: 'Reprovado', score: 1, violations: [{ severity: 'zzz' }] }] }],
    ['verdict with unknown label', { ...valid, events: [{ type: 'verdict', verdict: 'Talvez', score: 1, violations: [] }] }],
    ['verdict with non-numeric score', { ...valid, events: [{ type: 'verdict', verdict: 'Aprovado', score: 'x', violations: [] }] }],
    ['missing recordedAt', { ...valid, recordedAt: undefined }],
    ['not an object', null],
    ['persona constructor', { ...valid, persona: 'constructor' }],
    ['storeId __proto__', JSON.parse('{"version":1,"persona":"cacador","storeId":"__proto__","recordedAt":"x","events":[]}')],
  ])('rejects bad %s', (_n, data) => expect(() => parseCaseFile(data)).toThrow(/case file/i));
});
