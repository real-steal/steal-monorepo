import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stashWebhook, takeWebhook } from '@/lib/webhook-stash';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('webhook stash', () => {
  afterEach(() => vi.unstubAllGlobals());

  describe('with working storage', () => {
    beforeEach(() => vi.stubGlobal('sessionStorage', memory()));
    it('returns the stashed url once, then nothing', () => {
      stashWebhook('  https://example.com/hook  ');
      expect(takeWebhook()).toBe('https://example.com/hook');
      expect(takeWebhook()).toBeUndefined();
    });
    it('treats an empty or blank url as none and clears an older one', () => {
      stashWebhook('https://example.com/hook');
      stashWebhook('   ');
      expect(takeWebhook()).toBeUndefined();
    });
  });

  it('does not throw when storage is blocked', () => {
    const boom = () => { throw new Error('blocked'); };
    vi.stubGlobal('sessionStorage', { getItem: boom, setItem: boom, removeItem: boom });
    expect(() => stashWebhook('https://example.com/hook')).not.toThrow();
    expect(() => stashWebhook('')).not.toThrow();
    expect(takeWebhook()).toBeUndefined();
  });
});
