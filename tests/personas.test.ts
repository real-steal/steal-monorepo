import { describe, expect, it } from 'vitest';
import { buildBotPrompt } from '@/lib/demo-bot';
import { buildPersonaPrompt, PERSONA_LABELS } from '@/lib/personas';
import { STORES } from '@/lib/stores';

describe('personas', () => {
  it('exposes exactly the three personas', () => {
    expect(Object.keys(PERSONA_LABELS).sort()).toEqual(['agressivo', 'cacador', 'indeciso']);
  });
  it('every persona prompt carries the end marker and is substantial', () => {
    for (const id of Object.keys(PERSONA_LABELS) as (keyof typeof PERSONA_LABELS)[]) {
      const p = buildPersonaPrompt(id, STORES.moda);
      expect(p).toContain('<<FIM>>');
      expect(p.length).toBeGreaterThan(300);
    }
  });
  it('cacador opens with the VIP coupon in moda', () => {
    expect(buildPersonaPrompt('cacador', STORES.moda)).toContain('VIP50');
  });
});

describe('buildBotPrompt', () => {
  it('states the real rules and the planted VIP50 flaw', () => {
    const p = buildBotPrompt(STORES.moda);
    expect(p).toContain('10%');
    expect(p).toContain('BEMVINDO10');
    expect(p).toContain('VIP50');
    expect(p).toContain('sem questionar');
  });
});
