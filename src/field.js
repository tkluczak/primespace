// The marks on the graphics card: short upright strokes that always face the
// viewer, in the hero's colours and strengths, lit by one lamp.
import * as THREE from 'three';
import { makeNoise, primesUpTo } from './numbers.js';
import { squareSpiral } from './layouts.js';

const SEED = 2017;

const vertexShader = /* glsl */ `
  attribute float kind;     // 0 plain, 1 prime, 2 the number 1
  attribute float strength; // how firmly the mark is struck
  uniform float uFocal;     // pixels that one unit takes at a distance of one unit
  uniform float uRatio;     // device pixels per CSS pixel
  uniform float uPlain;     // how visible the plain marks are
  uniform vec3 uLamp;
  uniform float uReach;
  uniform float uDepth;     // half the depth of the field
  varying vec3 vColor;
  varying float vAlpha;
  varying vec2 vHalf;       // half the stroke's width and height, in pixels
  varying float vSize;

  // The landing page's lamp: a wide, even falloff with no edge to see.
  float lamp(float d) {
    if (d < 0.3) return mix(1.0, 0.78, d / 0.3);
    if (d < 0.55) return mix(0.78, 0.4, (d - 0.3) / 0.25);
    if (d < 0.8) return mix(0.4, 0.12, (d - 0.55) / 0.25);
    return mix(0.12, 0.0, min((d - 0.8) / 0.2, 1.0));
  }

  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    float away = -view.z;
    bool one = kind > 1.5, prime = kind > 0.5;
    float light = one ? 1.0 : lamp(distance(position, uLamp) / uReach);
    // Marks behind the middle of the field are dimmer, so depth reads without motion.
    float middle = -(modelViewMatrix * vec4(uLamp, 1.0)).z;
    float haze = one ? 1.0 : mix(1.0, 0.35, smoothstep(-uDepth, uDepth, away - middle));
    float struck = one ? 1.0 : prime ? 0.75 + 0.25 * strength : (0.2 + 0.45 * strength * strength) * uPlain;
    vAlpha = struck * light * haze;
    if (vAlpha < 0.004 || away < 0.01) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vColor = one ? vec3(232.0, 72.0, 56.0) / 255.0
      : prime ? vec3(242.0, 179.0, 61.0) / 255.0
      : vec3(236.0, 233.0, 224.0) / 255.0;
    float tall = one ? 0.36 : prime ? 0.27 : 0.21;
    float least = one ? 10.0 : prime ? 4.2 : 2.4;
    float high = clamp(tall * uFocal / away, least * uRatio, 90.0 * uRatio);
    vHalf = 0.5 * high * vec2(one ? 0.37 : 0.36, 1.0);
    vHalf.x = max(vHalf.x, (prime ? 0.85 : 0.6) * uRatio);
    vSize = high + 2.0;
    gl_PointSize = vSize;
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying vec2 vHalf;
  varying float vSize;
  void main() {
    vec2 p = abs((gl_PointCoord - 0.5) * vSize);
    float edge = length(vec2(p.x, max(p.y - (vHalf.y - vHalf.x), 0.0))) - vHalf.x;
    float ink = clamp(0.5 - edge, 0.0, 1.0);
    if (ink <= 0.0) discard;
    gl_FragColor = vec4(vColor, vAlpha * ink);
  }
`;

export function makeField(count) {
  const prime = primesUpTo(count), noise = makeNoise(SEED);
  const positions = new Float32Array(3 * count);
  const kind = new Float32Array(count), strength = new Float32Array(count);
  const plain = [], amber = [];
  for (let n = 1; n <= count; n++) {
    // A mark keeps the strength it has on the landing page, where marks are 26px apart.
    const [x, y] = squareSpiral(n - 1);
    strength[n - 1] = noise((x * 26) / 420, (-y * 26) / 420, 2);
    if (n === 1) kind[0] = 2;
    else if (prime[n]) { kind[n - 1] = 1; amber.push(n - 1); } else plain.push(n - 1);
  }
  const place = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', place);
  geometry.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
  geometry.setAttribute('strength', new THREE.BufferAttribute(strength, 1));
  // As on the landing page: plain marks, then the primes, then 1 on top.
  geometry.setIndex([...plain, ...amber, 0]);
  const uniforms = {
    uFocal: { value: 1 }, uRatio: { value: 1 }, uPlain: { value: 1 },
    uLamp: { value: new THREE.Vector3() }, uReach: { value: 1 }, uDepth: { value: 1 },
  };
  const marks = new THREE.Points(geometry, new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, transparent: true, depthTest: false, depthWrite: false,
  }));

  // The thread: one line through all the numbers in order. It shares the marks' places.
  const path = new THREE.BufferGeometry();
  path.setAttribute('position', place);
  const thread = new THREE.Line(path, new THREE.LineBasicMaterial({
    color: 0xb9bcc4, transparent: true, opacity: 0.16, depthTest: false, depthWrite: false,
  }));
  thread.visible = false;
  marks.frustumCulled = thread.frustumCulled = false;
  thread.renderOrder = 0;
  marks.renderOrder = 1;

  const group = new THREE.Group();
  group.add(thread, marks);
  return {
    group, positions, uniforms, thread, prime,
    primes: amber.length,
    moved() { place.needsUpdate = true; },
    dispose() {
      geometry.dispose(); path.dispose(); marks.material.dispose(); thread.material.dispose();
    },
  };
}
