/** Pointer offset inside a box (0..size) to a rotation in degrees, clamped to ±max. Centre is 0. */
export function tiltAngle(offset: number, size: number, max: number): number {
  if (!(size > 0)) return 0;
  const unit = (offset / size) * 2 - 1;
  return Math.max(-max, Math.min(max, unit * max));
}
