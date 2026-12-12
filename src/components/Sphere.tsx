'use client';

import { useEffect, useRef } from 'react';
import { useInView } from '@/hooks/useInView';
import { rotateDots, spherePoints } from '@/lib/sphere';

const TILT = 0.42;

/** Rotating dot sphere in canvas 2D. Decorative. Drawn only in an effect, paused off-screen, one still frame under reduced motion. */
export default function Sphere({ dots = 180, bigEvery = 30 }: { dots?: number; bigEvery?: number }) {
  const [wrap, visible] = useInView<HTMLDivElement>();
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = cv.current;
    const ctx = c?.getContext('2d');
    if (!visible || !c || !ctx) return;
    const pts = spherePoints(dots, bigEvery);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    let w = 0, dpr = 1, raf = 0;

    const draw = (now: number) => {
      if (!w) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, w);
      const R = w * 0.4;
      for (const p of rotateDots(pts, reduced ? 0.7 : (now - t0) * 0.00028, TILT)) {
        const d = (p.z + 1) / 2;
        const s = 1 + 0.14 * p.z;
        ctx.globalAlpha = 0.22 + 0.78 * d;
        ctx.fillStyle = p.big ? '#cff762' : '#0a0a0a';
        ctx.beginPath();
        ctx.arc(w / 2 + p.x * R * s, w / 2 + p.y * R * s, (p.big ? w * 0.026 : w * 0.0065) * (0.8 + 0.4 * d), 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const loop = (now: number) => { draw(now); raf = requestAnimationFrame(loop); };
    const fit = () => {
      const r = c.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width;
      c.width = Math.round(w * dpr);
      c.height = Math.round(r.height * dpr);
      if (reduced) draw(0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    if (!reduced) raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [visible, dots, bigEvery]);

  return (
    <div ref={wrap} className="sphere" aria-hidden>
      <canvas ref={cv} />
    </div>
  );
}
