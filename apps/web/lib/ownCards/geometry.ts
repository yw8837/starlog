/** A point in pixels, or in a card's own unit square ([0, 0] its top left as printed, [1, 1] its bottom right). */
export type Point = readonly [number, number];
/** A card seen by the camera: its printed top left, top right, bottom right and bottom left. */
export type Quad = readonly [Point, Point, Point, Point];

/** The projective map from the card's unit square to `quad`, so a pin set on the picture stays on it at any tilt. */
export function cardToScreen([a, b, c, d]: Quad): (point: Point) => Point {
  const sx = a[0] - b[0] + c[0] - d[0];
  const sy = a[1] - b[1] + c[1] - d[1];
  const dx1 = b[0] - c[0];
  const dx2 = d[0] - c[0];
  const dy1 = b[1] - c[1];
  const dy2 = d[1] - c[1];
  const det = dx1 * dy2 - dx2 * dy1;
  // A parallelogram (seen straight on) needs no perspective terms; a collapsed quad has none either.
  const g = det === 0 ? 0 : (sx * dy2 - dx2 * sy) / det;
  const h = det === 0 ? 0 : (dx1 * sy - sx * dy1) / det;
  const m = [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1]] as const;
  return ([u, v]) => {
    const w = g * u + h * v + 1;
    return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w];
  };
}

export const lerpQuad = (from: Quad, to: Quad, t: number): Quad => from.map((p, i) => [p[0] + (to[i]![0] - p[0]) * t, p[1] + (to[i]![1] - p[1]) * t]) as unknown as Quad;

export const scaleQuad = (quad: Quad, k: number): Quad => quad.map(([x, y]) => [x * k, y * k]) as unknown as Quad;

/** Where a quad measured on a `source`-sized picture lies when the picture is shown whole in `box` (object-fit: contain). */
export function fitQuad(quad: Quad, source: { width: number; height: number }, box: { width: number; height: number }): Quad {
  const k = Math.min(box.width / source.width, box.height / source.height);
  const x = (box.width - source.width * k) / 2;
  const y = (box.height - source.height * k) / 2;
  return quad.map(([a, b]) => [a * k + x, b * k + y]) as unknown as Quad;
}

/** The middle of the part of `source` that shows in a `box`-shaped window (object-fit: cover). */
export function visibleCrop(source: { width: number; height: number }, box: { width: number; height: number }) {
  const scale = Math.max(box.width / source.width, box.height / source.height);
  const width = Math.min(source.width, box.width / scale);
  const height = Math.min(source.height, box.height / scale);
  return { x: (source.width - width) / 2, y: (source.height - height) / 2, width, height };
}
