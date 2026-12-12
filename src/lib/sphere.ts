export type Dot = { x: number; y: number; z: number; big: boolean };

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Fibonacci sphere: `count` points on the unit sphere, every `bigEvery`-th one flagged as highlighted. Deterministic. */
export function spherePoints(count: number, bigEvery = 30): Dot[] {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const th = i * GOLDEN_ANGLE;
    return { x: Math.cos(th) * r, y, z: Math.sin(th) * r, big: i % bigEvery === 0 };
  });
}

/** Rotate around the vertical axis by `angle`, tilt the pole towards the viewer by `tilt`, and sort back to front. */
export function rotateDots(dots: Dot[], angle: number, tilt: number): Dot[] {
  const [cs, sn, ct, st] = [Math.cos(angle), Math.sin(angle), Math.cos(tilt), Math.sin(tilt)];
  return dots
    .map((p) => {
      const x = p.x * cs + p.z * sn;
      const z0 = -p.x * sn + p.z * cs;
      return { x, y: p.y * ct - z0 * st, z: p.y * st + z0 * ct, big: p.big };
    })
    .sort((a, b) => a.z - b.z);
}
