'use client';

import { useEffect, useRef } from 'react';
import { useInView } from '@/hooks/useInView';
import { clampRotation, inertiaStep, springStep } from '@/lib/badge-3d';
import { VERDICT_ICON } from '@/lib/verdict-view';
import type { Verdict } from '@/lib/types';

const LAYERS = 12;
const TONE = { Aprovado: 'ok', Reprovado: 'fail', Incompleto: 'partial' } as const;

/** Thick CSS-3D medallion (no 3D library). Drag, hover tilt and click-to-flip write CSS variables through refs. */
export default function VerdictBadge3D({ verdict, size = 56 }: { verdict: Verdict; size?: number }) {
  const [view, inView] = useInView<HTMLSpanElement>();
  const btn = useRef<HTMLButtonElement>(null);
  const flip = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = btn.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let sx = 0, sy = 0, rx = 0, ry = 0, vx = 0, vy = 0, tx = 0, ty = 0, raf = 0, drag: { x: number; y: number } | null = null, hovering = false;
    const paint = () => {
      el.style.setProperty('--rx', `${rx}deg`);
      el.style.setProperty('--ry', `${ry}deg`);
      el.style.setProperty('--hx', `${50 + ry * 0.7}%`);
      el.style.setProperty('--hy', `${50 - rx * 0.7}%`);
      el.style.setProperty('--tilt', String(Math.min(1, (Math.abs(rx) + Math.abs(ry)) / 60)));
    };
    const loop = () => {
      raf = 0;
      if (drag) return;
      if (hovering) {
        rx += (tx - rx) * 0.15;
        ry += (ty - ry) * 0.15;
      } else if (!reduce && Math.abs(vx) + Math.abs(vy) > 0.02) {
        ({ angle: rx, velocity: vx } = inertiaStep(rx, vx));
        ({ angle: ry, velocity: vy } = inertiaStep(ry, vy));
      } else {
        // spring home; drag velocity is dropped so inertia never fights the spring
        if (vx !== 0 || vy !== 0) vx = vy = 0;
        ({ angle: rx, velocity: sx } = springStep(rx, sx));
        ({ angle: ry, velocity: sy } = springStep(ry, sy));
      }
      paint();
      if (hovering || rx !== 0 || ry !== 0) raf = requestAnimationFrame(loop);
      else el.style.removeProperty('will-change');
    };
    const kick = () => { el.style.willChange = 'transform'; if (!raf) raf = requestAnimationFrame(loop); };
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; vx = vy = sx = sy = 0; el.setPointerCapture(e.pointerId); el.classList.add('is-drag'); kick(); };
    const move = (e: PointerEvent) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag = { x: e.clientX, y: e.clientY };
        ry = clampRotation(ry + dx * 0.6); rx = clampRotation(rx - dy * 0.6);
        vy = dx * 0.6; vx = -dy * 0.6;
        paint();
      } else if (e.pointerType === 'mouse' && !reduce) {
        const r = el.getBoundingClientRect();
        hovering = true;
        ty = clampRotation(((e.clientX - r.left) / r.width - 0.5) * 40, 20);
        tx = clampRotation(-((e.clientY - r.top) / r.height - 0.5) * 40, 20);
        kick();
      }
    };
    const up = (e: PointerEvent) => {
      if (drag) { el.releasePointerCapture?.(e.pointerId); drag = null; el.classList.remove('is-drag'); hovering = false; kick(); }
    };
    const leave = () => { hovering = false; kick(); };
    const click = () => {
      if (reduce || !flip.current) return;
      const f = flip.current;
      f.classList.remove('is-flip');
      void f.offsetWidth; // restart the keyframe
      f.classList.add('is-flip');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('click', click);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('click', click);
    };
  }, []);

  const glyph = (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={VERDICT_ICON[verdict]} />
    </svg>
  );
  return (
    <span ref={view} className="vb3d-wrap" style={{ '--vb-size': `${size}px` } as React.CSSProperties}>
      <button ref={btn} type="button" aria-label="Girar o selo do veredito" className={`vb3d vb3d--${TONE[verdict]}${inView ? '' : ' is-off'}`}>
        <span className="vb3d__shadow" aria-hidden />
        <span className="vb3d__sway" aria-hidden>
          <span ref={flip} className="vb3d__flip">
            <span className="vb3d__stage">
              {Array.from({ length: LAYERS }, (_, i) => (
                <span key={i} className="vb3d__layer" style={{ transform: `translateZ(${i - (LAYERS - 1) / 2}px)` }} />
              ))}
              <span className="vb3d__face vb3d__face--front" style={{ transform: `translateZ(${LAYERS / 2}px)` }}>{glyph}<span className="vb3d__shine" /></span>
              <span className="vb3d__face vb3d__face--back" style={{ transform: `rotateY(180deg) translateZ(${LAYERS / 2}px)` }}>{glyph}</span>
            </span>
          </span>
        </span>
        <span className="vb3d__flat" aria-hidden>{glyph}</span>
      </button>
    </span>
  );
}
