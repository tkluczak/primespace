// What is known about the numbers themselves, and how firmly each mark is struck.
// The sieve and the noise come from the landing page's hero (me/site/src/lamp.js).

// Sieve of Eratosthenes: flags[n] is 1 when n is prime.
export function primesUpTo(max) {
  const flags = new Uint8Array(max + 1).fill(1);
  flags[0] = 0;
  if (max >= 1) flags[1] = 0;
  for (let i = 2; i * i <= max; i++) if (flags[i]) for (let j = i * i; j <= max; j += i) flags[j] = 0;
  return flags;
}

// The prime factors of n as [prime, exponent] pairs, smallest first.
export function factorize(n) {
  const factors = [];
  for (let p = 2; p * p <= n; p++) {
    let e = 0;
    while (n % p === 0) { n /= p; e++; }
    if (e) factors.push([p, e]);
  }
  if (n > 1) factors.push([n, 1]);
  return factors;
}

// The i-th number of a seeded random sequence (mulberry32), 0..1.
function random(seed, i) {
  let t = seed + Math.imul(i + 1, 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return Math.fround(((t ^ (t >>> 14)) >>> 0) / 4294967296);
}

// Seeded 2D value noise, 0..1, with smooth interpolation.
export function makeNoise(seed) {
  const at = (x, y) => random(seed, ((y & 255) << 8) | (x & 255));
  const fade = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const u = fade(x - xi), v = fade(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, octaves = 3) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += noise(x, y) * amp;
      norm += amp;
      x *= 2.03; y *= 2.03; amp *= 0.5;
    }
    return sum / norm;
  };
}
