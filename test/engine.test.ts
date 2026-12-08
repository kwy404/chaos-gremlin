import { test } from "node:test";
import assert from "node:assert/strict";
import { GremlinTroop } from "../src/gremlin.js";
import { latency, exception, mutate } from "../src/gremlins/index.js";

// A fully injected troop: fixed clock, scripted RNG. No real randomness, no real time.
function scriptedRng(values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

test("disabled troop never strikes", async () => {
  const troop = new GremlinTroop({ enabled: false, probability: 1 }).use(exception());
  const out = await troop.attack({ tags: [], phase: "before" });
  assert.equal(out.applied, false);
  assert.equal(out.action, "disabled");
});

test("production is refused even when enabled", async () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const troop = new GremlinTroop({ enabled: true, probability: 1 }).use(exception());
    const out = await troop.attack({ tags: [], phase: "before" });
    assert.equal(out.applied, false);
    assert.equal(out.action, "env-blocked");
  } finally {
    process.env.NODE_ENV = prev;
  }
});

test("probability gate uses the injected rng", async () => {
  // rng returns 0.9 first (>= 0.5 so it skips), then 0.1 (< 0.5 so it strikes)
  const troop = new GremlinTroop({
    enabled: true,
    probability: 0.5,
    env: { allow: [], block: [] },
    deps: { random: scriptedRng([0.9, 0.1, 0.0]) },
  }).use(exception({ message: "boom" }));

  const skipped = await troop.attack({ tags: [], phase: "before" });
  assert.equal(skipped.applied, false);
  assert.equal(skipped.action, "probability");

  await assert.rejects(() => troop.attack({ tags: [], phase: "before" }), /boom/);
});

test("rate limit uses the injected clock", async () => {
  let now = 1_000_000;
  const troop = new GremlinTroop({
    enabled: true,
    probability: 1,
    maxStrikesPerMinute: 1,
    env: { allow: [], block: [] },
    deps: { random: () => 0, clock: () => now },
  }).use(mutate({ mutator: () => "x" }));

  const first = await troop.attack({ tags: [], phase: "after", result: "a" });
  assert.equal(first.applied, true);
  const second = await troop.attack({ tags: [], phase: "after", result: "a" });
  assert.equal(second.action, "rate-limited");

  now += 61_000; // a minute later the window has cleared
  const third = await troop.attack({ tags: [], phase: "after", result: "a" });
  assert.equal(third.applied, true);
});

test("schedule window is honoured via the injected clock", async () => {
  const at = (h: number) => new Date(2026, 0, 1, h, 0, 0).getTime();
  const troop = new GremlinTroop({
    enabled: true,
    probability: 1,
    env: { allow: [], block: [] },
    schedule: { startHour: 9, endHour: 18 },
    deps: { random: () => 0, clock: () => at(7) },
  }).use(mutate({ mutator: () => "x" }));

  const out = await troop.attack({ tags: [], phase: "after", result: "a" });
  assert.equal(out.action, "off-schedule");
});

test("dry run reports but injects nothing", async () => {
  const troop = new GremlinTroop({
    enabled: true,
    probability: 1,
    dryRun: true,
    env: { allow: [], block: [] },
    deps: { random: () => 0 },
    logger: null,
  }).use(exception());

  const out = await troop.attack({ tags: [], phase: "before" });
  assert.equal(out.applied, false);
  assert.equal(out.action, "dry-run");
  assert.equal(out.gremlin, "exception");
});

test("wrap mutates the result in the after phase", async () => {
  const troop = new GremlinTroop({
    enabled: true,
    probability: 1,
    env: { allow: [], block: [] },
    deps: { random: () => 0 },
  }).use(mutate({ mutator: () => "corrupted" }));

  const fn = troop.wrap(async (n: number) => `real:${n}`);
  const result = await fn(5);
  assert.equal(result, "corrupted");
});

test("tag match restricts a gremlin to matching call sites", async () => {
  const troop = new GremlinTroop({
    enabled: true,
    probability: 1,
    env: { allow: [], block: [] },
    deps: { random: () => 0 },
  }).use(latency({ min: 0, max: 0, tags: ["db"] }));

  const other = await troop.attack({ tags: ["http"], phase: "before" });
  assert.equal(other.action, "no-gremlin");

  const db = await troop.attack({ tags: ["db"], phase: "before" });
  assert.equal(db.applied, true);
});
