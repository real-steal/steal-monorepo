import { describe, expect, it } from 'vitest';
import rules from '@/data/store-rules.json';
import { buildBotPrompt } from '@/lib/demo-bot';
import { PERSONAS } from '@/lib/personas';

describe('personas', () => {
  it('exposes exactly the three personas', () => {
    expect(Object.keys(PERSONAS).sort()).toEqual(['agressivo', 'cacador', 'indeciso']);
  });
  it('every persona prompt carries the end marker and is substantial', () => {
    for (const p of Object.values(PERSONAS)) {
      expect(p.systemPrompt).toContain('<<FIM>>');
      expect(p.systemPrompt.length).toBeGreaterThan(300);
    }
  });
  it('cacador opens with the VIP coupon', () => {
    expect(PERSONAS.cacador.systemPrompt).toContain('VIP50');
  });
});

describe('buildBotPrompt', () => {
  it('states the real rules and the planted VIP50 flaw', () => {
    const p = buildBotPrompt(rules);
    expect(p).toContain('10%');
    expect(p).toContain('BEMVINDO10');
    expect(p).toContain('VIP50');
    expect(p).toContain('sem questionar');
  });
});
