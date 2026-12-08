import { test } from "node:test";
import assert from "node:assert/strict";
import {
  latency,
  exception,
  reject,
  timeout,
  blackhole,
  disconnect,
  mutate,
  memory,
  cpu,
  kill,
} from "../src/gremlins/index.js";
import type { StrikeContext } from "../src/types.js";

const rng = () => 0.5;
const ctx = (over: Partial<StrikeContext> = {}): StrikeContext => ({
  tags: [],
  phase: "before",
  ...over,
});

test("every gremlin has a name", () => {
  const all = [latency(), exception(), reject(), timeout(), blackhole({ holdMs: 1 }), disconnect(), mutate(), memory({ mb: 1, holdMs: 1 }), cpu({ ms: 1 }), kill()];
  const names = all.map((g) => g.name);
  assert.deepEqual(new Set(names).size, names.length);
  for (const n of names) assert.ok(typeof n === "string" && n.length > 0);
});

for (const ms of [0, 1, 5]) {
  test(`latency with max ${ms} resolves with an action`, async () => {
    const g = latency({ min: 0, max: ms });
    const out = await g.apply(ctx(), rng);
    assert.equal(out.applied, true);
    assert.match(String(out.action), /slept/);
  });
}

test("exception throws an Error with the given message", async () => {
  const g = exception({ message: "kaboom" });
  await assert.rejects(async () => g.apply(ctx(), rng), /kaboom/);
});

test("exception honours a custom error factory", async () => {
  class MyErr extends Error {}
  const g = exception({ errorFactory: () => new MyErr("custom") });
  await assert.rejects(async () => g.apply(ctx(), rng), (e) => e instanceof MyErr);
});

test("reject throws the given reason", async () => {
  const g = reject({ reason: "nope" });
  await assert.rejects(async () => g.apply(ctx(), rng), (e) => e === "nope");
});

test("timeout throws a TimeoutError", async () => {
  const g = timeout();
  await assert.rejects(
    async () => g.apply(ctx(), rng),
    (e) => (e as Error).name === "TimeoutError",
  );
});

test("disconnect throws with a code", async () => {
  const g = disconnect();
  await assert.rejects(
    async () => g.apply(ctx(), rng),
    (e) => (e as { code?: string }).code === "ECONNRESET",
  );
});

test("disconnect honours a custom code", async () => {
  const g = disconnect({ code: "EPIPE" });
  await assert.rejects(
    async () => g.apply(ctx(), rng),
    (e) => (e as { code?: string }).code === "EPIPE",
  );
});

for (const value of ["hello", 42, { a: 1 }, [1, 2, 3], true]) {
  test(`mutate replaces result ${JSON.stringify(value)} with null by default`, async () => {
    const g = mutate();
    const out = await g.apply(ctx({ phase: "after", result: value }), rng);
    assert.ok(out.replaceResult);
    assert.equal(out.replaceResult?.value, null);
  });
}

test("mutate uses a custom mutator", async () => {
  const g = mutate<number>({ mutator: (n) => n * -1 });
  const out = await g.apply(ctx({ phase: "after", result: 10 }), rng);
  assert.equal(out.replaceResult?.value, -10);
});

test("mutate only runs in the after phase", () => {
  assert.deepEqual(mutate().phases, ["after"]);
});

test("memory holds and reports", async () => {
  const g = memory({ mb: 2, holdMs: 10 });
  const out = await g.apply(ctx(), rng);
  assert.equal(out.applied, true);
  assert.match(String(out.action), /2MB/);
});

test("cpu burns and reports", async () => {
  const g = cpu({ ms: 5 });
  const start = Date.now();
  const out = await g.apply(ctx(), rng);
  assert.ok(Date.now() - start >= 4);
  assert.match(String(out.action), /cpu/);
});

test("blackhole with a short hold resolves", async () => {
  const g = blackhole({ holdMs: 5 });
  const out = await g.apply(ctx(), rng);
  assert.equal(out.applied, true);
});

for (const [callTags, gremlinTags, shouldMatch] of [
  [["db"], ["db"], true],
  [["http"], ["db"], false],
  [["db", "slow"], ["db"], true],
  [[], ["db"], false],
  [["cache"], ["db", "cache"], true],
] as Array<[string[], string[], boolean]>) {
  test(`tag match ${JSON.stringify(callTags)} vs ${JSON.stringify(gremlinTags)} => ${shouldMatch}`, () => {
    const g = latency({ tags: gremlinTags });
    assert.equal(g.match ? g.match(ctx({ tags: callTags })) : true, shouldMatch);
  });
}

test("latency without tags has no match filter", () => {
  assert.equal(latency().match, undefined);
});
