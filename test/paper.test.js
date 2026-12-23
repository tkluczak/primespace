import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS } from '../src/layouts.js';
import { foldedDirections, makePaper, STRETCH } from '../src/paper.js';

const COUNT = 61 ** 2; // whole rings
const place = (id) => LAYOUTS.find((l) => l.id === id).place(COUNT);
const square = place('ulam-square'), disc = place('sacks-disc');
const paper = makePaper(square, disc), out = new Float32Array(3 * COUNT);
const radius = (p, i) => Math.hypot(p[i], p[i + 1], p[i + 2]);
const between = (p, i, j) => Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2]);
const between2 = (p, q, i) => Math.hypot(p[i] - q[i], p[i + 1] - q[i + 1], p[i + 2] - q[i + 2]);

test('the paper way starts and ends on the two spirals', () => {
  const { rim } = paper.at(1, out);
  assert.deepEqual(out, square);
  for (let i = 2; i < rim.length; i += 3) assert.equal(rim[i], 0); // the sheet is flat too
  paper.at(0, out);
  assert.deepEqual(out, disc);
});

test('the lines out from 1 fill the full turn of the sheet and move without jumps', () => {
  let before = null;
  for (let k = 0; k <= 180; k++) {
    const a = STRETCH + (k / 180) * (1 - STRETCH), d = foldedDirections(a);
    let length = 0;
    for (let i = 3; i < d.length; i += 3) length += between(d, i, i - 3);
    // Measured in straight pieces, which cut the corner of the crease near a = 2/3 a little.
    assert.ok(Math.abs(length / (2 * Math.PI) - 1) < (a > 0.9 ? 1e-5 : 1e-4), `${a}: ${length / (2 * Math.PI)}`);
    if (before) for (let i = 0; i < d.length; i += 3) assert.ok(between2(d, before, i) < 0.12, `${a}: jump of ${between2(d, before, i)}`);
    before = d;
  }
});

test('folding neither stretches nor shrinks the sheet', () => {
  for (const a of [STRETCH, 0.3, 0.5, 0.755, 0.9, 0.99]) {
    assert.equal(paper.at(a, out).kept, 1);
    let off = 0, longest = 0;
    const steps = [];
    for (let i = 3; i < out.length; i += 3) {
      off = Math.max(off, Math.abs(radius(out, i) - radius(square, i)));
      // Neighbours in the spiral are one unit apart on the sheet. Straight
      // through the air they can only be closer, and only where it bends sharply.
      const step = between(out, i, i - 3);
      longest = Math.max(longest, step);
      if (radius(square, i) > 10) steps.push(step);
    }
    steps.sort((p, q) => p - q);
    assert.ok(off < 1e-3, `${a}: distance from 1 is off by ${off}`);
    assert.ok(longest < 1.001, `${a}: a step of ${longest}`);
    assert.ok(steps[Math.floor(steps.length * 0.05)] > 0.99, `${a}: ${steps[Math.floor(steps.length * 0.05)]}`);
  }
});
