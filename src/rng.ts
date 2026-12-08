import type { Rng } from "./types.js";

/**
 * mulberry32: a tiny, fast, seedable PRNG.
 * Deterministic when seeded, which makes chaos reproducible in tests.
 */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A non-deterministic RNG backed by Math.random. */
export const systemRng: Rng = () => Math.random();

/** Pick an integer in [min, max] inclusive. */
export function intBetween(rng: Rng, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}
