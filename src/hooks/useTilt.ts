'use client';

import { useCallback, useRef, type PointerEvent } from 'react';
import { tiltAngle } from '@/lib/tilt';

/**
 * Writes --rx/--ry (degrees) on the element while a mouse moves over it; CSS turns them into a rotation.
 * No React state per move. Touch and pen are ignored, and so is reduced motion (the CSS also drops the transform).
 */
export function useTilt<T extends HTMLElement>(max = 5) {
  const ref = useRef<T | null>(null);
  const onPointerMove = useCallback((e: PointerEvent<T>) => {
    const el = ref.current ?? e.currentTarget;
    if (e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--ry', `${tiltAngle(e.clientX - r.left, r.width, max)}deg`);
    el.style.setProperty('--rx', `${-tiltAngle(e.clientY - r.top, r.height, max)}deg`);
  }, [max]);
  const onPointerLeave = useCallback((e: PointerEvent<T>) => {
    const el = ref.current ?? e.currentTarget;
    el.style.removeProperty('--rx');
    el.style.removeProperty('--ry');
  }, []);
  return { ref, onPointerMove, onPointerLeave };
}
