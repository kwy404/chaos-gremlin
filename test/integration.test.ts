import { test } from "node:test";
import assert from "node:assert/strict";
import { GremlinTroop } from "../src/gremlin.js";
import { exception, latency, mutate, kill } from "../src/gremlins/index.js";
import { expressGremlin } from "../src/integrations/express.js";
import { wrapFetch } from "../src/integrations/fetch.js";
import { collectStrikes } from "../src/log.js";
import { chaosMonkey, simianArmy, networkChaos, latencyMonkey, resourceChaos } from "../src/troops.js";

const alwaysOn = () =>
  new GremlinTroop({ enabled: true, probability: 1, env: { allow: [], block: [] }, deps: { random: () => 0 }, logger: null });

for (const [name, troopFactory, expected] of [
  ["latencyMonkey", latencyMonkey, 1],
  ["chaosMonkey", chaosMonkey, 3],
  ["networkChaos", networkChaos, 3],
  ["resourceChaos", resourceChaos, 2],
  ["simianArmy", simianArmy, 7],
] as Array<[string, () => ReturnType<typeof simianArmy>, number]>) {
  test(`troop preset ${name} has ${expected} gremlins`, () => {
    assert.equal(troopFactory().length, expected);
  });
}

test("kill gremlin is ignored unless allowKill is set", () => {
  const troop = new GremlinTroop({ logger: null }).use(kill());
  assert.equal(troop.config.gremlins.includes("kill"), false);
});

test("kill gremlin is registered when allowKill is true", () => {
  const troop = new GremlinTroop({ allowKill: true, logger: null }).use(kill());
  assert.equal(troop.config.gremlins.includes("kill"), true);
});

test("express middleware calls next on a quiet request", async () => {
  const troop = new GremlinTroop({ enabled: false });
  const mw = expressGremlin(troop);
  await new Promise<void>((resolve, reject) => {
    mw({ path: "/x" }, {}, (err) => (err ? reject(err) : resolve()));
  });
  assert.ok(true);
});

test("express middleware fails the request when a gremlin throws", async () => {
  const troop = alwaysOn().use(exception({ message: "down" }));
  const mw = expressGremlin(troop, { failStatus: 503 });
  let status = 0;
  let body: unknown = null;
  const res = {
    setHeader() {},
    status(code: number) {
      status = code;
      return res;
    },
    json(b: unknown) {
      body = b;
      return b;
    },
  };
  await new Promise<void>((resolve) => {
    mw({ path: "/pay" }, res, () => resolve());
    setTimeout(resolve, 50);
  });
  assert.equal(status, 503);
  assert.match(JSON.stringify(body), /injected/);
});

test("express middleware sets the chaos header on a strike", async () => {
  const troop = alwaysOn().use(latency({ min: 0, max: 0 }));
  const headers: Record<string, string> = {};
  const mw = expressGremlin(troop);
  await new Promise<void>((resolve) => {
    mw({ path: "/x" }, { setHeader: (k: string, v: string) => (headers[k] = v) }, () => resolve());
  });
  assert.equal(headers["x-chaos-gremlin"], "latency");
});

test("wrapFetch delegates to the base fetch when quiet", async () => {
  const troop = new GremlinTroop({ enabled: false });
  const base = async () => ({ ok: true });
  const { fetch } = wrapFetch(troop, base);
  const r = (await fetch("https://example.com")) as { ok: boolean };
  assert.equal(r.ok, true);
});

test("wrapFetch respects the only filter", async () => {
  let called = 0;
  const base = async () => {
    called++;
    return { ok: true };
  };
  const troop = alwaysOn().use(mutate({ mutator: () => ({ ok: false, chaos: true }) }));
  const { fetch } = wrapFetch(troop, base, { only: ["api.internal"] });
  await fetch("https://public.example.com");
  assert.equal(called, 1);
});

test("collectStrikes records what the troop does", async () => {
  const troop = alwaysOn().use(mutate({ mutator: () => "x" }));
  const { entries, stop } = collectStrikes(troop);
  await troop.attack({ tags: ["db"], phase: "after", target: "q", result: "a" });
  stop();
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.gremlin, "mutate");
  assert.equal(entries[0]?.target, "q");
});

test("reset restores deterministic rng", async () => {
  const troop = new GremlinTroop({ enabled: true, probability: 0.5, seed: 5, env: { allow: [], block: [] } }).use(
    latency({ min: 0, max: 0 }),
  );
  const first = await troop.attack({ tags: [], phase: "before" });
  troop.reset();
  const second = await troop.attack({ tags: [], phase: "before" });
  assert.equal(first.action, second.action);
});
