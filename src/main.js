// The simulator: camera, change from one representation to another, controls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeField } from './field.js';
import { LAYOUTS } from './layouts.js';
import { makeMorph, PATHS } from './morph.js';
import { factorize } from './numbers.js';
import { makePaper } from './paper.js';

const $ = (id) => document.getElementById(id);
const canvas = $('space'), tag = $('tag'), tip = $('tip');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 47.99rem)');
const MORPH_MS = 3200;
const DOCK_PX = 110;
const VIEW = new THREE.Vector3(-0.5, 0.34, 1).normalize(); // where the camera looks from
const fmt = (n) => n.toLocaleString('en-US');
const byId = (id) => LAYOUTS.find((l) => l.id === id);

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch {
  $('failed').hidden = false;
  document.body.classList.add('no-space');
  throw new Error('WebGL is not available');
}
renderer.setClearColor(0x0b0c0e);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.autoRotateSpeed = 0.6;

const state = {
  edge: 15, // the field holds the (2 * edge + 1)^3 numbers that complete an Ulam cube
  count: 0,
  from: null, // a representation, or null for a change that began on the way
  to: byId(location.hash.slice(1)) ?? LAYOUTS[0],
  t: 1,
  path: 'blend',
  reach: 1.8, // of the field's radius
  chosen: 0, // the number followed, or 0
  hovered: 0,
};
let field, morph, paper = null, places = new Map();
let startFit, endFit, fit = { centre: new THREE.Vector3(), radius: 1 };
let dirty = true, run = null;

// ------------------------------------------------------------------ the field

// The box around the places and the number 1, at the origin, decides what the
// camera looks at and from how far.
function measure(p) {
  const box = new THREE.Box3().setFromArray(p).expandByPoint(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  let far = centre.lengthSq();
  for (let i = 0; i < p.length; i += 3) {
    far = Math.max(far, (p[i] - centre.x) ** 2 + (p[i + 1] - centre.y) ** 2 + (p[i + 2] - centre.z) ** 2);
  }
  return { centre, radius: Math.sqrt(far) };
}

const between = (a, b, w) => ({ centre: a.centre.clone().lerp(b.centre, w), radius: a.radius + (b.radius - a.radius) * w });

function placeOf(layout) {
  if (!places.has(layout.id)) {
    const p = layout.place(state.count);
    places.set(layout.id, { p, fit: measure(p) });
  }
  return places.get(layout.id);
}

// Between the square and the disc the marks can also be on a sheet of paper.
const FOLDS = ['ulam-square', 'sacks-disc'];
const foldable = () => state.from !== state.to && FOLDS.includes(state.from?.id) && FOLDS.includes(state.to.id);

function setMorph(start, end) {
  morph = makeMorph(start.p, end.p);
  startFit = start.fit;
  endFit = end.fit;
}

function build() {
  const plain = field?.uniforms.uPlain.value ?? 1, thread = field?.thread.visible ?? false;
  if (field) { scene.remove(field.group); field.dispose(); }
  state.count = (2 * state.edge + 1) ** 3;
  places = new Map();
  paper = null;
  field = makeField(state.count);
  field.uniforms.uPlain.value = plain;
  field.thread.visible = thread;
  scene.add(field.group);
  state.from ??= state.to;
  if (state.chosen > state.count) choose(0);
  state.hovered = 0;
  setMorph(placeOf(state.from), placeOf(state.to));
  $('number').max = state.count;
  $('count-out').textContent = fmt(state.count);
  $('about').textContent = state.to.about(state.count);
}

// Puts the marks at progress t and returns what the camera should follow.
function placeMarks(t) {
  if (state.path === 'paper' && foldable()) {
    const [square, disc] = FOLDS.map((id) => placeOf(byId(id)));
    paper ??= makePaper(square.p, disc.p);
    const { rim, kept } = paper.at(state.to.id === FOLDS[0] ? t : 1 - t, field.positions);
    field.paper(kept === 1 ? rim : null);
    return between(disc.fit, measure(rim), kept);
  }
  morph.at(t, state.path, field.positions);
  field.paper(null);
  return between(startFit, endFit, PATHS[state.path].weight(t));
}

// Moves to progress t. The camera keeps its angle and its zoom, and follows
// the middle and the size of the field.
function setProgress(t) {
  state.t = t;
  const next = placeMarks(t);
  field.moved();
  const { centre, radius } = next;
  const offset = camera.position.clone().sub(controls.target).multiplyScalar(radius / fit.radius);
  controls.target.sub(fit.centre).multiplyScalar(radius / fit.radius).add(centre);
  camera.position.copy(controls.target).add(offset);
  fit = next;
  $('scrub').value = Math.round(t * 1000);
  showFacts();
  dirty = true;
}

// How far the camera must be to see all of the field in the room above the dock.
function viewDistance() {
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const room = Math.min(innerHeight - DOCK_PX, innerWidth) / innerHeight;
  return (fit.radius * 1.02) / Math.sin(Math.atan(half * room));
}

function resetView() {
  controls.target.copy(fit.centre);
  camera.position.copy(fit.centre).addScaledVector(VIEW, viewDistance());
  camera.up.set(0, 1, 0);
  dirty = true;
}

// ------------------------------------------------------------------ changes

function goTo(layout) {
  if (layout === state.to) {
    if (state.t < 1) play(1);
    return;
  }
  const end = placeOf(layout);
  if (state.t >= 1 || state.from === state.to) {
    state.from = state.to;
    setMorph(placeOf(state.from), end);
  } else if (state.t <= 0 && state.from) {
    setMorph(placeOf(state.from), end);
  } else {
    // Asked for on the way: it starts from where the marks are now.
    const p = field.positions.slice();
    state.from = null;
    setMorph({ p, fit: { centre: fit.centre.clone(), radius: fit.radius } }, end);
  }
  state.to = layout;
  state.t = 0;
  history.replaceState(null, '', `#${layout.id}`);
  showNames();
  play(1);
}

function play(to) {
  const from = state.t;
  if (reducedMotion.matches) { run = null; setProgress(to); return; }
  run = { from, to, start: performance.now(), ms: MORPH_MS * Math.abs(to - from) };
  dirty = true;
}

function stepRun(now) {
  if (!run) return;
  const u = run.ms > 0 ? Math.min(Math.max(now - run.start, 0) / run.ms, 1) : 1;
  const { from, to } = run;
  if (u === 1) run = null;
  setProgress(u === 1 ? to : from + (to - from) * u * u * (3 - 2 * u));
}

// ------------------------------------------------------------------ words

function showNames() {
  const { from, to } = state;
  $('name').textContent = to.name;
  $('about').textContent = to.about(state.count);
  $('scrub-from').textContent = from ? from.name : 'On the way';
  $('scrub-to').textContent = to.name;
  document.querySelector('.scrub').classList.toggle('idle', from === to);
  $('scrub').disabled = from === to;
  $('paper-note').hidden = state.path !== 'paper' || foldable();
  for (const b of $('layouts').children) b.setAttribute('aria-pressed', String(b.dataset.id === to.id));
}

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const power = (e) => (e === 1 ? '' : [...String(e)].map((d) => SUPER[d]).join(''));
function describe(n) {
  if (n === 1) return 'where it starts';
  return field.prime[n] ? 'prime' : factorize(n).map(([p, e]) => p + power(e)).join(' × ');
}

function choose(n) {
  state.chosen = n;
  $('number').value = n || '';
  $('facts').hidden = !n;
  tag.hidden = !n;
  if (n) {
    $('fact-n').textContent = fmt(n);
    $('fact-what').textContent = describe(n);
    $('tag-text').textContent = fmt(n);
  }
  showFacts();
  dirty = true;
}

function showFacts() {
  const n = state.chosen;
  if (!n) return;
  const p = field.positions, i = 3 * (n - 1);
  $('fact-near').textContent = morph.near[n - 1].toFixed(2);
  $('fact-now').textContent = Math.hypot(p[i], p[i + 1], p[i + 2]).toFixed(2);
  $('fact-far').textContent = morph.far[n - 1].toFixed(2);
}

// ------------------------------------------------------------------ pointing at a mark

const matrix = new THREE.Matrix4();

// Where a number is on the screen, in CSS pixels, or null behind the camera.
function onScreen(n, e = matrix.elements) {
  const p = field.positions, i = 3 * (n - 1), x = p[i], y = p[i + 1], z = p[i + 2];
  const w = e[3] * x + e[7] * y + e[11] * z + e[15];
  if (w <= 0) return null;
  return {
    x: (((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2) * innerWidth,
    y: ((1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2) * innerHeight,
    away: w,
  };
}

// The number under the pointer, or 0. The red mark is easier to hit than the others.
function pick(px, py, reach) {
  const one = onScreen(1);
  if (one && Math.hypot(one.x - px, one.y - py) < reach * 1.4) return 1; // the tip of the cone: paper never covers it
  const plain = field.uniforms.uPlain.value > 0;
  const found = [];
  for (let n = 2; n <= state.count; n++) {
    if (!plain && !field.prime[n]) continue;
    const s = onScreen(n);
    if (!s) continue;
    // Of marks behind each other, the front one; and a prime before its neighbours.
    const d = Math.hypot(s.x - px, s.y - py) + (3 * (s.away - controls.getDistance())) / fit.radius - (field.prime[n] ? 1.5 : 0);
    if (d < reach && Math.hypot(s.x - px, s.y - py) < reach) found.push({ n, d });
  }
  found.sort((a, b) => a.d - b.d);
  return found.find(({ n }) => !field.covered(n, camera))?.n ?? 0;
}

let pointer = null, down = null;
canvas.addEventListener('pointermove', (e) => {
  pointer = e.pointerType === 'mouse' && e.buttons === 0 ? { x: e.clientX, y: e.clientY } : null;
  dirty = true;
});
canvas.addEventListener('pointerleave', () => { pointer = null; dirty = true; });
canvas.addEventListener('pointerdown', (e) => {
  down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
});
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  const n = pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 10 : 22);
  // The landing page's gesture: a click on the red mark rearranges the marks.
  if (n === 1) goTo(LAYOUTS[(LAYOUTS.indexOf(state.to) + 1) % LAYOUTS.length]);
  else choose(n);
});

function showPointed() {
  const n = pointer && !run ? pick(pointer.x, pointer.y, 10) : 0;
  canvas.style.cursor = n ? 'pointer' : '';
  tip.hidden = !n;
  if (!n) return;
  const s = onScreen(n);
  tip.textContent = n === 1 ? '1: click for the next representation' : `${fmt(n)}: ${describe(n)}`;
  tip.classList.toggle('left', s.x > innerWidth - 260);
  tip.style.transform = `translate(${s.x}px, ${s.y}px)`;
}

function showTag() {
  if (!state.chosen) return;
  const s = onScreen(state.chosen);
  tag.hidden = !s;
  if (s) tag.style.transform = `translate(${s.x}px, ${s.y}px)`;
}

// ------------------------------------------------------------------ frames

function resize() {
  const before = camera.position.distanceTo(controls.target) / viewDistance();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // The field's middle is in the middle of the room above the dock.
  camera.setViewOffset(innerWidth, innerHeight, 0, DOCK_PX / 2, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
  const offset = camera.position.clone().sub(controls.target).setLength(before * viewDistance());
  camera.position.copy(controls.target).add(offset);
  dirty = true;
}

function frame(now) {
  requestAnimationFrame(frame);
  stepRun(now);
  controls.update();
  if (!dirty) return; // nothing moved: the last picture stands
  dirty = false;
  camera.near = fit.radius / 500;
  camera.far = fit.radius * 60;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const u = field.uniforms, ratio = renderer.getPixelRatio();
  u.uRatio.value = ratio;
  u.uFocal.value = (innerHeight * ratio) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  u.uLamp.value.copy(controls.target);
  u.uReach.value = fit.radius * state.reach;
  u.uDepth.value = fit.radius;
  renderer.render(scene, camera);
  showTag();
  showPointed();
}

// ------------------------------------------------------------------ controls

for (const l of LAYOUTS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.id = l.id;
  b.textContent = l.name;
  b.addEventListener('click', () => goTo(l));
  $('layouts').append(b);
}
for (const [id, { name }] of Object.entries(PATHS)) {
  const label = document.createElement('label'), input = document.createElement('input');
  label.className = 'check';
  Object.assign(input, { type: 'radio', name: 'path', value: id, checked: id === state.path });
  input.addEventListener('change', () => { state.path = id; setProgress(state.t); showNames(); });
  label.append(input, ` ${name}`);
  $('paths').append(label);
}
$('scrub').addEventListener('input', (e) => { run = null; setProgress(e.target.value / 1000); });
$('find').addEventListener('submit', (e) => { e.preventDefault(); $('number').blur(); });
$('number').addEventListener('change', (e) => {
  const n = Math.round(Number(e.target.value));
  choose(n >= 1 ? Math.min(n, state.count) : 0);
});
$('count').value = state.edge;
$('count').addEventListener('input', (e) => {
  $('count-out').textContent = fmt((2 * e.target.value + 1) ** 3);
});
$('count').addEventListener('change', (e) => {
  run = null;
  const t = state.t;
  state.edge = Number(e.target.value);
  build();
  setProgress(t);
  showNames();
});
const percent = (id, set) => {
  const input = $(id), show = () => { $(`${id}-out`).textContent = `${input.value}%`; };
  input.addEventListener('input', () => { set(input.value / 100); show(); dirty = true; });
  return (v) => { input.value = v * 100; show(); };
};
percent('plain', (v) => { field.uniforms.uPlain.value = v; })(1);
percent('lamp', (v) => { state.reach = v; })(state.reach);
$('thread').addEventListener('change', (e) => { field.thread.visible = e.target.checked; dirty = true; });
$('turn').addEventListener('change', (e) => { controls.autoRotate = e.target.checked; dirty = true; });
$('reset').addEventListener('click', resetView);
// Scrolling, pinching and keys move the camera between two frames, so ask to be told.
controls.addEventListener('change', () => { dirty = true; });
addEventListener('resize', resize);
addEventListener('hashchange', () => { const l = byId(location.hash.slice(1)); if (l) goTo(l); });

if (narrow.matches) $('panel').open = false;
build();
setProgress(1);
resetView();
resize();
resetView();
showNames();
requestAnimationFrame(frame);
