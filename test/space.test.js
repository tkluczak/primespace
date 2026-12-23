import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS, squareSpiral, towerColumns } from '../src/layouts.js';
import { makeMorph, PATHS } from '../src/morph.js';
import { factorize, primesUpTo } from '../src/numbers.js';

const COUNT = 21 ** 3;
const places = Object.fromEntries(LAYOUTS.map((l) => [l.id, l.place(COUNT)]));
const at = (p, n) => p.subarray(3 * (n - 1), 3 * n);
const dist = (p, n, m = 1) => Math.hypot(...[0, 1, 2].map((c) => at(p, n)[c] - at(p, m)[c]));
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} is not ${b}`);

// The hero's own numbering (me/site/src/lamp.js), the other way round.
function heroSpiralNumber(x, y) {
  const k = Math.max(Math.abs(x), Math.abs(y));
  if (k === 0) return 1;
  const m = (2 * k + 1) ** 2;
  if (y === -k) return m - (k - x);
  if (x === -k) return m - 2 * k - (y + k);
  if (y === k) return m - 4 * k - (x + k);
  return m - 6 * k - (k - y);
}

test('primes and factors', () => {
  const prime = primesUpTo(10000);
  assert.equal(prime.reduce((a, b) => a + b), 1229);
  for (let n = 2; n <= 10000; n++) {
    const f = factorize(n);
    assert.equal(f.reduce((a, [p, e]) => a * p ** e, 1), n);
    assert.equal(prime[n] === 1, f.length === 1 && f[0][1] === 1);
  }
});

test('every representation has 1 at the origin and no two numbers in one place', () => {
  for (const { id } of LAYOUTS) {
    const p = places[id];
    assert.deepEqual([...at(p, 1)].map(Math.abs), [0, 0, 0], id);
    assert.ok(p.every(Number.isFinite), id);
    const seen = new Set();
    for (let n = 1; n <= COUNT; n++) seen.add([...at(p, n)].map((c) => c.toFixed(3)).join());
    assert.equal(seen.size, COUNT, id);
  }
});

test('the square spiral is the one on the landing page', () => {
  for (let n = 1; n <= COUNT; n++) assert.equal(heroSpiralNumber(...squareSpiral(n - 1)), n);
});

test('perfect squares stand in one row of the Sacks disc', () => {
  for (let k = 1; k * k <= COUNT; k++) near(at(places['sacks-disc'], k * k)[1], 0, 1e-4, k * k);
});

test('perfect cubes stand on one axis of the Sacks ball', () => {
  for (let k = 1; k ** 3 <= COUNT; k++) {
    const [x, , z] = at(places['sacks-ball'], k ** 3);
    near(Math.hypot(x, z), 0, 1e-4, k ** 3);
  }
});

test('the Ulam cube fills whole cubes in unit steps, with one diagonal per shell', () => {
  const p = places['ulam-cube'];
  for (let k = 1; k <= 10; k++) {
    let diagonals = 0;
    for (let n = (2 * k - 1) ** 3 + 1; n <= (2 * k + 1) ** 3; n++) {
      assert.equal(Math.max(...at(p, n).map(Math.abs)), k, `shell of ${n}`);
      const step = dist(p, n, n - 1);
      if (step !== 1) { near(step, Math.SQRT2, 1e-6, `step to ${n}`); diagonals++; }
    }
    assert.equal(diagonals, 1, `shell ${k}`);
  }
});

test('primes use only the columns of the tower that are coprime to it', () => {
  for (const [count, used] of [[3000, 8], [COUNT, 48]]) {
    const columns = towerColumns(count), prime = primesUpTo(count), seen = new Set();
    for (let n = 2; n <= count; n++) if (prime[n] && columns % n) seen.add(n % columns);
    assert.equal(seen.size, used);
  }
});

test('on the way, the distance from 1 is the average of start and target', () => {
  const out = new Float32Array(3 * COUNT);
  for (const a of LAYOUTS) for (const b of LAYOUTS) {
    const from = places[a.id], to = places[b.id], morph = makeMorph(from, to);
    for (const path of ['blend', 'hold']) {
      assert.deepEqual(morph.at(0, path, out), from);
      assert.deepEqual(morph.at(1, path, out), to);
      for (const t of [0.001, 0.2, 0.5, 0.7, 0.999]) {
        morph.at(t, path, out);
        const w = PATHS[path].weight(t);
        if (t === 0.5) assert.equal(w, 0.5);
        let worst = 0;
        for (let i = 0; i < out.length; i += 3) {
          const r = (p) => Math.hypot(p[i], p[i + 1], p[i + 2]);
          worst = Math.max(worst, Math.abs(r(out) - ((1 - w) * r(from) + w * r(to))));
        }
        assert.ok(worst < 1e-3, `${a.id} to ${b.id}, ${path} ${t}: off by ${worst}`);
      }
    }
  }
});

test('the held path keeps the plain mean for the middle half', () => {
  for (const t of [0.25, 0.4, 0.6, 0.75]) assert.equal(PATHS.hold.weight(t), 0.5);
});

test('marks arrive without a jump, also from straight across 1', () => {
  const from = new Float32Array([0, 0, 0, 2, 0, 0, 0, 0, 3, 1, 1, 0]);
  const to = new Float32Array([0, 0, 0, -4, 0, 0, 0, 0, -3, 2, 2, 0]);
  const morph = makeMorph(from, to), out = new Float32Array(12);
  morph.at(0.999999, 'blend', out);
  out.forEach((c, i) => near(c, to[i], 1e-3, i));
  morph.at(0.5, 'blend', out);
  assert.deepEqual([...at(out, 2)].map((c) => Math.round(c * 1000) / 1000 + 0), [0, 3, 0]); // stays flat
});
