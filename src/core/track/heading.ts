// Direction of travel along a track path, for drawing a car that faces where it is going.
// Uses x/y only for *where along the lap* the path goes (see docs/data-sources.md, Reliability):
// the heading of the shared path, never a driver's own line.

/**
 * Heading in radians at every point of a path (0 = +x, counter-clockwise positive, y pointing up),
 * from the chord between the points `span` samples before and after. A wider span smooths the noise
 * of the position feed (±2–3 m) at the cost of turning slightly early into corners.
 * `closed` treats the path as a lap (the last point connects to the first).
 */
export function headingsRad(xs: readonly number[], ys: readonly number[], span = 3, closed = true): number[] {
  const count = Math.min(xs.length, ys.length);
  if (count < 2) return Array.from({ length: count }, () => 0);
  const reach = Math.max(1, Math.floor(span));
  const at = (index: number): number => (closed ? ((index % count) + count) % count : Math.min(count - 1, Math.max(0, index)));
  const headings: number[] = [];
  let previous = 0;
  for (let i = 0; i < count; i++) {
    const before = at(i - reach);
    const after = at(i + reach);
    const dx = (xs[after] ?? 0) - (xs[before] ?? 0);
    const dy = (ys[after] ?? 0) - (ys[before] ?? 0);
    // Repeated points (car stopped, duplicated samples) keep the last known heading.
    const heading = dx === 0 && dy === 0 ? previous : Math.atan2(dy, dx);
    headings.push(heading);
    previous = heading;
  }
  return headings;
}

/** Signed smallest rotation from `from` to `to`, in (−π, π]. */
export function shortestTurnRad(from: number, to: number): number {
  const turn = (((to - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  return turn === -Math.PI ? Math.PI : turn;
}

/**
 * Eases an angle toward a target along the shortest turn. `rate` is how fast (per second) the gap
 * closes: after 1/rate seconds about 63% of the turn is done. Frame-rate independent.
 */
export function easeAngleRad(current: number, target: number, elapsedSec: number, rate = 12): number {
  const share = 1 - Math.exp(-Math.max(0, elapsedSec) * rate);
  return current + shortestTurnRad(current, target) * share;
}
