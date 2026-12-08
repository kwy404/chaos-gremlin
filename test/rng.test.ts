import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32, intBetween, systemRng } from "../src/rng.js";

const seeds = [0, 1, 2, 7, 42, 99, 256, 1024, 31337, 65535, 123456, 999999, 2 ** 20, 7919, 50021, 80021, 90001, 111111, 222222, 424242];

for (const seed of seeds) {
  test(`mulberry32(${seed}) is deterministic`, () => {
    const a = mulberry32(seed);
    const b = mulberry32(seed);
    for (let i = 0; i < 25; i++) assert.equal(a(), b());
  });
}

for (const seed of seeds.slice(0, 12)) {
  test(`mulberry32(${seed}) stays in [0, 1)`, () => {
    const r = mulberry32(seed);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      assert.ok(v >= 0 && v < 1, `out of range: ${v}`);
    }
  });
}

const ranges: Array<[number, number]> = [
  [0, 0],
  [0, 1],
  [1, 6],
  [0, 10],
  [5, 5],
  [10, 20],
  [100, 200],
  [0, 1000],
  [-5, 5],
  [-10, -1],
];

for (const [min, max] of ranges) {
  test(`intBetween stays within [${min}, ${max}]`, () => {
    const r = mulberry32(min * 31 + max + 1);
    for (let i = 0; i < 500; i++) {
      const v = intBetween(r, min, max);
      assert.ok(Number.isInteger(v));
      assert.ok(v >= min && v <= max, `got ${v}`);
    }
  });
}

test("systemRng returns a number in [0, 1)", () => {
  for (let i = 0; i < 100; i++) {
    const v = systemRng();
    assert.ok(v >= 0 && v < 1);
  }
});

test("two different seeds diverge", () => {
  const a = mulberry32(1);
  const b = mulberry32(2);
  let same = 0;
  for (let i = 0; i < 50; i++) if (a() === b()) same++;
  assert.ok(same < 5);
});
