// The way from one representation to another.
//
// On the landing page a mark travels in a straight line, so marks that change
// sides cut through the middle and the field caves in on 1. Here a mark's
// distance from 1 is always an average of its distance at the start and at the
// target, and only its direction turns, along the shortest arc around 1.
//
// `weight(t)` is the target's share in that average, for progress t from 0 to 1:
//   - blend: grows evenly, so the average is the plain mean halfway
//   - hold:  goes to the plain mean, keeps it for the middle half, then leaves it
//   - paper: a folded sheet where there is one (paper.js), otherwise as blend
//   - line:  the landing page's straight line, to compare with

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(Math.max(t, 0), 1);

export const PATHS = {
  blend: { name: 'Moving average', weight: (t) => t },
  hold: { name: 'Held at the mean', weight: (t) => (smooth(clamp01(4 * t)) + smooth(clamp01(4 * t - 3))) / 2 },
  line: { name: 'Straight line', weight: (t) => t },
  paper: { name: 'Folded paper', weight: (t) => t },
};

// `from` and `to` are places as in layouts.js, with the number 1 at the origin.
// `at(t, path, out)` writes the places at progress t.
export function makeMorph(from, to) {
  const count = from.length / 3;
  const near = new Float32Array(count), far = new Float32Array(count), angle = new Float32Array(count);
  // Each mark turns in the plane of u (its direction at the start) and v (square to u, towards the target).
  const u = new Float32Array(3 * count), v = new Float32Array(3 * count);

  for (let n = 0, i = 0; n < count; n++, i += 3) {
    const r0 = Math.hypot(from[i], from[i + 1], from[i + 2]);
    const r1 = Math.hypot(to[i], to[i + 1], to[i + 2]);
    near[n] = r0;
    far[n] = r1;
    if (r0 === 0 && r1 === 0) continue;
    // A mark that starts or ends on 1 has only one direction to speak of.
    const a = r0 > 0 ? from : to, ra = r0 || r1, b = r1 > 0 ? to : from, rb = r1 || r0;
    const ux = a[i] / ra, uy = a[i + 1] / ra, uz = a[i + 2] / ra;
    const bx = b[i] / rb, by = b[i + 1] / rb, bz = b[i + 2] / rb;
    const dot = ux * bx + uy * by + uz * bz;
    let vx = bx - dot * ux, vy = by - dot * uy, vz = bz - dot * uz;
    let across = Math.hypot(vx, vy, vz);
    angle[n] = Math.atan2(across, dot);
    if (across < 1e-6) {
      angle[n] = dot > 0 ? 0 : Math.PI;
      // Straight across 1 every arc is as short as the next: take the one that
      // turns anticlockwise in the x, y plane, so flat fields stay flat.
      [vx, vy, vz] = Math.hypot(ux, uy) > 1e-6 ? [-uy, ux, 0] : [1, 0, 0];
      across = Math.hypot(vx, vy, vz);
    }
    u[i] = ux; u[i + 1] = uy; u[i + 2] = uz;
    v[i] = vx / across; v[i + 1] = vy / across; v[i + 2] = vz / across;
  }

  function at(t, path, out) {
    if (t <= 0) { out.set(from); return out; }
    if (t >= 1) { out.set(to); return out; }
    if (path === 'line') {
      for (let i = 0; i < out.length; i++) out[i] = from[i] + (to[i] - from[i]) * t;
      return out;
    }
    const w = PATHS[path].weight(t);
    for (let n = 0, i = 0; n < count; n++, i += 3) {
      const r = near[n] + (far[n] - near[n]) * w, a = angle[n] * t;
      const c = r * Math.cos(a), s = r * Math.sin(a);
      out[i] = c * u[i] + s * v[i];
      out[i + 1] = c * u[i + 1] + s * v[i + 1];
      out[i + 2] = c * u[i + 2] + s * v[i + 2];
    }
    return out;
  }

  return { at, near, far };
}
