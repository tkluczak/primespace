// The representations: each one gives every number a place in space.
//
// `place(count)` returns a Float32Array of x, y, z per number; the number n is
// at index 3 * (n - 1). All of them share three rules, so they can be morphed
// into each other and compared:
//   - the number 1 is at the origin
//   - neighbouring marks are about one unit apart: one mark per unit of area
//     in the flat ones, one per unit of volume in the solid ones
//   - y is up, and the flat ones face the viewer (the x, y plane)

const TAU = 2 * Math.PI;

// The i-th place of an anticlockwise square spiral, i from 0 at the centre and
// 1 to its right. This is the hero's numbering, with n = i + 1.
export function squareSpiral(i) {
  if (i === 0) return [0, 0];
  const k = Math.ceil((Math.sqrt(i + 1) - 1) / 2);
  const s = i - (2 * k - 1) ** 2; // steps along ring k, from 0
  if (s < 2 * k) return [k, -k + 1 + s];
  if (s < 4 * k) return [k - 1 - (s - 2 * k), k];
  if (s < 6 * k) return [-k, k - 1 - (s - 4 * k)];
  return [-k + 1 + (s - 6 * k), -k];
}

function ulamSquare(count) {
  const out = new Float32Array(3 * count);
  for (let i = 0; i < count; i++) {
    const [x, y] = squareSpiral(i);
    out[3 * i] = x;
    out[3 * i + 1] = y;
  }
  return out;
}

// Distance sqrt(n), angle 2*pi*sqrt(n), so the perfect squares stand in one row.
const SACKS_STEP = 1 / Math.sqrt(Math.PI); // one mark per unit of area

function sacks(count, depth) {
  const out = new Float32Array(3 * count);
  for (let n = 2; n <= count; n++) {
    const root = Math.sqrt(n), i = 3 * (n - 1);
    // Moved one step, so that 1 is at the origin.
    out[i] = SACKS_STEP * (root * Math.cos(TAU * root) - 1);
    out[i + 1] = SACKS_STEP * root * Math.sin(TAU * root);
    out[i + 2] = depth * SACKS_STEP * (root - 1);
  }
  return out;
}

// The square spiral wrapped around cubes. Shell k is the surface of a cube with
// 2k + 1 marks on each edge. It is walked in one go: out from the middle of one
// face in a square spiral, round the four sides layer by layer, then in to the
// middle of the opposite face, where the next shell starts. Every step is one
// unit long except one per shell, a diagonal onto the last face: without it
// such a walk is impossible (the two middles are the same colour of a 3D
// chessboard, and a shell has an even number of marks).
function ulamCube(count) {
  const out = new Float32Array(3 * count);
  let i = 1, front = 1;
  const put = (x, y, z) => {
    if (i >= count) return;
    out[3 * i] = x;
    out[3 * i + 1] = y;
    out[3 * i + 2] = z * front;
    i++;
  };
  for (let k = 1; i < count; k++, front = -front) {
    const face = (2 * k + 1) ** 2, inner = (2 * k - 1) ** 2, ring = 8 * k;
    for (let s = 0; s < face; s++) put(...squareSpiral(s), k);
    // Each layer starts under the end of the one before it, so the start slips
    // back by one mark a layer: by the last layer, exactly one side of the cube.
    let start = ring - 1;
    for (let z = k - 1; z > -k; z--) {
      for (let s = 0; s < ring; s++) put(...squareSpiral(inner + ((start + s) % ring)), z);
      start = (start + ring - 1) % ring;
    }
    // So the last face's spiral is the first one's, a quarter turn back.
    for (let s = face - 1; s >= 0; s--) {
      const [x, y] = squareSpiral(s);
      put(y, -x, -k);
    }
  }
  return out;
}

// The Sacks spiral with cube roots: distance cbrt(n) from the centre. From one
// perfect cube to the next the curve winds from pole to pole at an even density,
// so all perfect cubes stand on one axis, the even ones opposite the odd ones.
const BALL_STEP = Math.cbrt(3 / (4 * Math.PI)); // one mark per unit of volume

function sacksBall(count) {
  const out = new Float32Array(3 * count);
  for (let n = 1, k = 1; n <= count; n++) {
    if (n === (k + 1) ** 3) k++;
    const part = (n - k ** 3) / ((k + 1) ** 3 - k ** 3);
    const pole = k % 2 ? 1 : -1;
    const polar = Math.acos(1 - 2 * part), turn = 3 * k * polar;
    const r = BALL_STEP * Math.cbrt(n), i = 3 * (n - 1);
    out[i] = r * Math.sin(polar) * Math.cos(turn);
    out[i + 1] = pole * r * Math.cos(polar) - BALL_STEP; // 1 is at the origin
    out[i + 2] = r * Math.sin(polar) * Math.sin(turn);
  }
  return out;
}

// A helix with one column per remainder. The number of columns is a product of
// the first primes, so every later prime is in a column that shares no factor
// with it: 8 columns of 30, or 48 of 210. The rest hold no primes at all.
export const towerColumns = (count) => (count < 4000 ? 30 : 210);

function residueTower(count) {
  const out = new Float32Array(3 * count), columns = towerColumns(count);
  const r = columns / TAU;
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / columns;
    out[3 * i] = r * Math.sin(a);
    out[3 * i + 1] = i / columns;
    out[3 * i + 2] = r * (Math.cos(a) - 1);
  }
  return out;
}

export const LAYOUTS = [
  {
    id: 'ulam-square',
    name: 'Ulam square',
    about: () => 'A square spiral out from 1. Primes gather on diagonals.',
    place: ulamSquare,
  },
  {
    id: 'sacks-disc',
    name: 'Sacks disc',
    about: () => 'Distance √n, one turn per perfect square. The squares stand in one row, and primes gather on curves.',
    place: (count) => sacks(count, 0),
  },
  {
    id: 'sacks-cone',
    name: 'Sacks cone',
    about: () => 'The Sacks disc pushed back in depth by √n for each number, with 1 at the tip in front.',
    place: (count) => sacks(count, -1.2),
  },
  {
    id: 'sacks-ball',
    name: 'Sacks ball',
    about: () => 'Distance ∛n, wound from pole to pole between perfect cubes. All the cubes stand on one axis.',
    place: sacksBall,
  },
  {
    id: 'ulam-cube',
    name: 'Ulam cube',
    about: () => 'The square spiral wrapped around cubes, shell after shell, with 1 in the middle.',
    place: ulamCube,
  },
  {
    id: 'residue-tower',
    name: 'Residue tower',
    about: (count) => (towerColumns(count) === 30
      ? '30 numbers a turn. After 2, 3 and 5, primes appear in only 8 of the 30 columns.'
      : '210 numbers a turn. After 2, 3, 5 and 7, primes appear in only 48 of the 210 columns.'),
    place: residueTower,
  },
];
