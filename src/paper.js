// The way between the Ulam square and the Sacks disc if the numbers were printed
// on a square sheet of paper, which bends but neither stretches nor shrinks.
//
// Going round 1 once in the square is going round it twice in the disc. So on
// the flat way between them, with `a` the square's share and b = 1 - a, the
// direction v on the sheet ends up near a*e^(iv) + b*e^(i(2v + 90 degrees)), and
// all of a line out from 1 is scaled alike. What is squeezed there must leave
// the plane here: every line out from 1 stays straight and keeps its length, and
// only its direction changes. The sheet is a cone with its tip at 1.
//
// The directions of those lines draw a closed curve on a sphere around 1. The
// sheet is unstretched exactly when that curve is as long as the circle it
// comes from (2*pi) and is walked at an even pace. Here the curve is the flat
// one laid over the sphere, scaled to that length. Many other folds are
// possible; this one keeps the pattern of the flat picture.
//
//   a = 1    the flat sheet
//   a = 2/3  the squeezed part has closed into a sharp crease
//   below    the sheet passes through itself, which real paper cannot do
//   a = 0    a steep cone wound twice. The disc itself needs twice the sheet's
//            area, so the last step to it (a < STRETCH) stretches the paper.
import { squareSpiral } from './layouts.js';

const TAU = 2 * Math.PI;
export const STEPS = 1440; // straight pieces in the curve, and in the sheet's rim
export const STRETCH = 0.1;

// The directions on the flat sheet at even angles, from straight down (-90 degrees) anticlockwise.
const COS = new Float64Array(STEPS + 1), SIN = new Float64Array(STEPS + 1);
for (let i = 0; i <= STEPS; i++) {
  const v = -Math.PI / 2 + (TAU * i) / STEPS;
  COS[i] = Math.cos(v);
  SIN[i] = Math.sin(v);
}

// The curve on the sphere for the share `a`: x, y, z for each of the directions above.
export function foldedDirections(a) {
  const out = new Float64Array(3 * (STEPS + 1));
  if (a >= 1) { // exactly flat
    for (let i = 0; i <= STEPS; i++) { out[3 * i] = COS[i]; out[3 * i + 1] = SIN[i]; }
    return out;
  }
  const flat = new Float64Array(3 * (STEPS + 1)); // x, y and the distance from the middle
  const raw = new Float64Array(3 * (STEPS + 1)), along = new Float64Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) {
    const c = COS[i], s = SIN[i], j = 3 * i;
    const x = a * c - (1 - a) * 2 * s * c, y = a * s + (1 - a) * (c * c - s * s);
    flat[j] = x;
    flat[j + 1] = y;
    flat[j + 2] = Math.sqrt(x * x + y * y);
  }
  // Lays the flat curve over the sphere, its distance from the middle becoming
  // `scale` times that angle from the pole that faces the viewer.
  const lay = (scale) => {
    for (let i = 0, j = 0; i <= STEPS; i++, j += 3) {
      const r = flat[j + 2], k = r > 1e-12 ? Math.sin(scale * r) / r : scale;
      raw[j] = k * flat[j]; raw[j + 1] = k * flat[j + 1]; raw[j + 2] = Math.cos(scale * r);
      if (!i) continue;
      const dx = raw[j] - raw[j - 3], dy = raw[j + 1] - raw[j - 2], dz = raw[j + 2] - raw[j - 1];
      along[i] = along[i - 1] + Math.sqrt(dx * dx + dy * dy + dz * dz); // hypot is many times slower
    }
    return along[STEPS];
  };
  // The curve grows with `scale` up to a longest one, then shrinks again. The
  // right length is met before that, so look for the longest until one is long
  // enough. Only next to the flat sheet (a > 0.96) is even the longest curve too
  // short, by less than a thousandth of a percent.
  let low = 1, high = 2.4, enough = 0;
  for (let i = 0; i < 18 && !enough; i++) {
    const p = low + (high - low) / 3, q = high - (high - low) / 3;
    const atP = lay(p), atQ = lay(q);
    if (atP > TAU) enough = p;
    else if (atQ > TAU) enough = q;
    else if (atP < atQ) low = p;
    else high = q;
  }
  if (enough) {
    low = 0.3;
    high = enough;
    for (let i = 0; i < 26; i++) {
      const mid = (low + high) / 2;
      if (lay(mid) < TAU) low = mid; else high = mid;
    }
  }
  const length = lay(high);
  for (let i = 0, j = 0; i <= STEPS; i++) {
    const s = (length * i) / STEPS;
    while (j < STEPS - 1 && along[j + 1] < s) j++;
    const f = Math.min((s - along[j]) / (along[j + 1] - along[j] || 1), 1);
    for (let c = 0; c < 3; c++) out[3 * i + c] = raw[3 * j + c] + (raw[3 * j + 3 + c] - raw[3 * j + c]) * f;
  }
  return out;
}

// `square` and `disc` are places as in layouts.js.
export function makePaper(square, disc) {
  const count = square.length / 3;
  // Where each mark is on the sheet does not change: its distance from 1, the
  // direction before it, and how far it is from there to the next one.
  const radius = new Float32Array(count), before = new Uint16Array(count), part = new Float32Array(count);
  for (let n = 0, i = 0; n < count; n++, i += 3) {
    const turn = (((Math.atan2(square[i + 1], square[i]) + Math.PI / 2 + TAU) % TAU) / TAU) * STEPS;
    const j = Math.min(Math.floor(turn), STEPS - 1);
    radius[n] = Math.hypot(square[i], square[i + 1]);
    before[n] = 3 * j;
    part[n] = turn - j;
  }
  const half = Math.max(...squareSpiral(count - 1).map(Math.abs)) + 0.5; // the sheet ends half a step after the last ring
  const rim = new Float32Array(3 * (STEPS + 1));
  return {
    // Writes the places for the square's share `a`. Returns the sheet's rim, and
    // how much of the sheet is `kept`: below 1 it is being stretched into the disc.
    at(a, out) {
      const d = foldedDirections(Math.max(a, STRETCH)), kept = Math.min(a / STRETCH, 1);
      if (a >= 1) out.set(square);
      else for (let n = 0, i = 0; n < count; n++, i += 3) {
        const r = radius[n], j = before[n], f = part[n], g = 1 - f;
        out[i] = r * (d[j] * g + d[j + 3] * f);
        out[i + 1] = r * (d[j + 1] * g + d[j + 4] * f);
        out[i + 2] = r * (d[j + 2] * g + d[j + 5] * f);
      }
      if (kept < 1) for (let i = 0; i < out.length; i++) out[i] = disc[i] + (out[i] - disc[i]) * kept;
      for (let i = 0; i <= STEPS; i++) {
        const r = half / Math.max(Math.abs(COS[i]), Math.abs(SIN[i]));
        for (let c = 0; c < 3; c++) rim[3 * i + c] = r * d[3 * i + c];
      }
      return { rim, kept };
    },
  };
}
