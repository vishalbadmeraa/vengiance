export function createRNG(seed) {
  let s = seed | 0;
  return {
    next() { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296; },
    range(min, max) { return min + this.next() * (max - min); },
    int(min, max) { return Math.floor(this.range(min, max + 1)); }
  };
}

export function createSFC32(seed) {
  const s = [seed & 0xFFFFFFFF, (seed + 0x9E3779B9) & 0xFFFFFFFF, (seed + 0x3C6EF372) & 0xFFFFFFFF, 0];
  for (let i = 0; i < 10; i++) {
    const t = (((s[0] + s[1]) >>> 0) + s[3]) >>> 0;
    s[3] = s[3] + 1 | 0;
    s[0] = s[1] ^ (s[1] >>> 9);
    s[1] = s[2] + (s[2] << 3) | 0;
    s[2] = ((s[2] << 21) | (s[2] >>> 11)) + t >>> 0;
  }
  return {
    next() {
      const t = (((s[0] + s[1]) >>> 0) + s[3]) >>> 0;
      s[3] = s[3] + 1 | 0;
      s[0] = s[1] ^ (s[1] >>> 9);
      s[1] = s[2] + (s[2] << 3) | 0;
      s[2] = ((s[2] << 21) | (s[2] >>> 11)) + t >>> 0;
      return (t >>> 0) / 4294967296;
    }
  };
}

// PCG32 (XSH-RR output, 64-bit LCG state via BigInt) — high-quality seeded RNG
// with good statistical properties and cheap seeding, unlike the LCG above.
const PCG_MULT = 6364136223846793005n;
const PCG_MASK = (1n << 64n) - 1n;

export function createPCG32(seed = 42, stream = 54) {
  let state = BigInt(seed >>> 0);
  const inc = ((BigInt(stream >>> 0) << 1n) | 1n) & PCG_MASK;
  const step = () => {
    state = (state * PCG_MULT + inc) & PCG_MASK;
    const xorshifted = Number((((state >> 18n) ^ state) >> 27n) & 0xFFFFFFFFn);
    const rot = Number((state >> 59n) & 31n);
    return ((xorshifted >>> rot) | (xorshifted << ((-rot) & 31))) >>> 0;
  };
  // warm up so the stream is fully mixed before first use
  for (let i = 0; i < 10; i++) step();
  return {
    next() { return step() / 4294967296; },
    next32() { return step(); },
    range(min, max) { return min + this.next() * (max - min); },
    int(min, max) { return Math.floor(this.range(min, max + 1)); }
  };
}
