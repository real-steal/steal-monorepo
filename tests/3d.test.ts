import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ExampleTest from '@/components/ExampleTest';
import Sphere from '@/components/Sphere';
import { describe, expect, it } from 'vitest';
import { rotateDots, spherePoints } from '@/lib/sphere';
import { tiltAngle } from '@/lib/tilt';

describe('spherePoints', () => {
  const pts = spherePoints(180, 30);
  it('makes the requested count, all on the unit sphere', () => {
    expect(pts).toHaveLength(180);
    for (const p of pts) expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1, 10);
  });
  it('is deterministic and flags every 30th dot', () => {
    expect(spherePoints(180, 30)).toEqual(pts);
    expect(pts.filter((p) => p.big)).toHaveLength(6);
  });
  it('rotation keeps radius and sorts back to front', () => {
    const r = rotateDots(pts, 1.2, 0.42);
    expect(r).toHaveLength(180);
    for (const p of r) expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1, 10);
    for (let i = 1; i < r.length; i++) expect(r[i].z).toBeGreaterThanOrEqual(r[i - 1].z);
  });
});

describe('tiltAngle', () => {
  it('is 0 at the centre and ±max at the edges', () => {
    expect(tiltAngle(50, 100, 6)).toBe(0);
    expect(tiltAngle(0, 100, 6)).toBe(-6);
    expect(tiltAngle(100, 100, 6)).toBe(6);
  });
  it('clamps outside the box and survives a zero size', () => {
    expect(tiltAngle(500, 100, 6)).toBe(6);
    expect(tiltAngle(-500, 100, 6)).toBe(-6);
    expect(tiltAngle(10, 0, 6)).toBe(0);
  });
});

describe('static render', () => {
  it('Sphere renders an aria-hidden canvas wrapper and ExampleTest a labelled image, without throwing', () => {
    const sphere = renderToStaticMarkup(createElement(Sphere));
    expect(sphere).toContain('aria-hidden');
    expect(sphere).toContain('<canvas');
    const ex = renderToStaticMarkup(createElement(ExampleTest));
    expect(ex).toContain('role="img"');
    expect(ex).toContain('Exemplo ilustrativo');
    expect(ex).toContain('Reprovado');
  });
});
