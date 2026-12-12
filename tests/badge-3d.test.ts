import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import VerdictBadge3D from '@/components/VerdictBadge3D';
import { clampRotation, inertiaStep, springStep } from '@/lib/badge-3d';
import { VERDICT_ICON } from '@/lib/verdict-view';

describe('badge-3d helpers', () => {
  it('clamps rotation', () => {
    expect(clampRotation(200)).toBe(70);
    expect(clampRotation(-200)).toBe(-70);
    expect(clampRotation(10, 20)).toBe(10);
  });
  it('inertia decays to a stop and respects the clamp', () => {
    let s = { angle: 0, velocity: 10 };
    for (let i = 0; i < 200; i++) s = inertiaStep(s.angle, s.velocity);
    expect(s.velocity).toBe(0);
    expect(Math.abs(s.angle)).toBeLessThanOrEqual(70);
  });
  it('spring returns to rest', () => {
    let s = { angle: 50, velocity: 0 };
    for (let i = 0; i < 300; i++) s = springStep(s.angle, s.velocity);
    expect(s).toEqual({ angle: 0, velocity: 0 });
  });
});

describe('VerdictBadge3D', () => {
  it.each(['Aprovado', 'Reprovado', 'Incompleto'] as const)('%s renders a labelled button, the glyph and 12+ layers', (v) => {
    const html = renderToStaticMarkup(createElement(VerdictBadge3D, { verdict: v }));
    expect(html).toContain('<button type="button" aria-label="Girar o selo do veredito"');
    expect(html).toContain(VERDICT_ICON[v]);
    expect(html.match(/vb3d__layer/g)!.length).toBeGreaterThanOrEqual(12);
  });
  it('css has reduced-motion and forced-colors fallbacks', () => {
    const css = readFileSync('src/app/globals.css', 'utf8');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.vb3d__sway \{ animation: none/);
    expect(css).toMatch(/forced-colors: active\) \{\s*\.vb3d__sway, \.vb3d__shadow \{ display: none/);
  });
});
