/** Pure helpers for the 3D verdict badge: rotation lives in refs, never in React state. */
export const MAX_TILT = 70; // degrees, both axes

export const clampRotation = (deg: number, max = MAX_TILT): number => Math.max(-max, Math.min(max, deg));

/** One frame of inertia: velocity (deg/frame) decays by friction and stops below the epsilon. */
export function inertiaStep(angle: number, velocity: number, friction = 0.92): { angle: number; velocity: number } {
  const v = Math.abs(velocity) < 0.02 ? 0 : velocity * friction;
  return { angle: clampRotation(angle + v), velocity: v };
}

/** One frame of a damped spring back to 0 (rest). */
export function springStep(angle: number, velocity: number, stiffness = 0.08, damping = 0.82): { angle: number; velocity: number } {
  const v = (velocity - angle * stiffness) * damping;
  const a = angle + v;
  return Math.abs(a) < 0.05 && Math.abs(v) < 0.05 ? { angle: 0, velocity: 0 } : { angle: a, velocity: v };
}
