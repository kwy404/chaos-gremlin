import { delay, createTimeoutError } from "deadlynx";
import type { Gremlin, StrikeContext, StrikeOutcome, Rng } from "../types.js";
import { intBetween } from "../rng.js";

/** latency: make a call slow by sleeping a random time inside [min, max] ms. */
export function latency(opts: { min?: number; max?: number; tags?: string[] } = {}): Gremlin {
  const min = opts.min ?? 200;
  const max = opts.max ?? 2000;
  return {
    name: "latency",
    match: tagMatch(opts.tags),
    async apply(_ctx, rng): Promise<StrikeOutcome> {
      const ms = intBetween(rng, min, max);
      await delay(ms);
      return { applied: true, action: `slept ${ms}ms`, detail: { ms } };
    },
  };
}

/** exception: throw a real Error, as if the code blew up. */
export function exception(
  opts: { message?: string; errorFactory?: () => Error; tags?: string[] } = {},
): Gremlin {
  const make = opts.errorFactory ?? (() => new Error(opts.message ?? "chaos-gremlin: injected exception"));
  return {
    name: "exception",
    match: tagMatch(opts.tags),
    apply(): StrikeOutcome {
      throw make();
    },
  };
}

/** reject: reject the promise with a non-Error reason, the classic footgun. */
export function reject(opts: { reason?: unknown; tags?: string[] } = {}): Gremlin {
  return {
    name: "reject",
    match: tagMatch(opts.tags),
    apply(): StrikeOutcome {
      throw opts.reason ?? "chaos-gremlin: injected rejection";
    },
  };
}

/** timeout: throw a TimeoutError, to exercise your timeout and retry paths. */
export function timeout(opts: { message?: string; tags?: string[] } = {}): Gremlin {
  return {
    name: "timeout",
    match: tagMatch(opts.tags),
    apply(): StrikeOutcome {
      throw createTimeoutError(opts.message ?? "chaos-gremlin: injected timeout");
    },
  };
}

/** blackhole: hang the call. With no holdMs it never resolves (use with care). */
export function blackhole(opts: { holdMs?: number; tags?: string[] } = {}): Gremlin {
  const hold = opts.holdMs ?? Infinity;
  return {
    name: "blackhole",
    match: tagMatch(opts.tags),
    async apply(): Promise<StrikeOutcome> {
      await delay(hold);
      return { applied: true, action: hold === Infinity ? "hung forever" : `hung ${hold}ms` };
    },
  };
}

/** disconnect: throw a connection-reset style error, like a dropped socket. */
export function disconnect(opts: { code?: string; tags?: string[] } = {}): Gremlin {
  const code = opts.code ?? "ECONNRESET";
  return {
    name: "disconnect",
    match: tagMatch(opts.tags),
    apply(): StrikeOutcome {
      const err = new Error(`chaos-gremlin: injected ${code}`) as Error & { code?: string };
      err.code = code;
      throw err;
    },
  };
}

/** mutate: corrupt the result after a call returns (runs in the "after" phase). */
export function mutate<T = unknown>(opts: { mutator?: (value: T) => unknown; tags?: string[] } = {}): Gremlin {
  const mutator = opts.mutator ?? (() => null);
  return {
    name: "mutate",
    phases: ["after"],
    match: tagMatch(opts.tags),
    apply(ctx: StrikeContext): StrikeOutcome {
      const value = mutator(ctx.result as T);
      return { applied: true, action: "mutated result", replaceResult: { value } };
    },
  };
}

/** memory: allocate and hold buffers to simulate a memory leak, then release. */
export function memory(opts: { mb?: number; holdMs?: number; tags?: string[] } = {}): Gremlin {
  const mb = opts.mb ?? 64;
  const holdMs = opts.holdMs ?? 5000;
  return {
    name: "memory",
    match: tagMatch(opts.tags),
    async apply(): Promise<StrikeOutcome> {
      const held: Buffer[] = [];
      for (let i = 0; i < mb; i++) held.push(Buffer.alloc(1024 * 1024, 1));
      void delay(holdMs).then(() => {
        held.length = 0;
      });
      return { applied: true, action: `held ${mb}MB for ${holdMs}ms`, detail: { mb, holdMs } };
    },
  };
}

/** cpu: burn the CPU in a busy loop for a stretch, to simulate a hot path. */
export function cpu(opts: { ms?: number; tags?: string[] } = {}): Gremlin {
  const ms = opts.ms ?? 250;
  return {
    name: "cpu",
    match: tagMatch(opts.tags),
    apply(): StrikeOutcome {
      const end = Date.now() + ms;
      let x = 0;
      while (Date.now() < end) x += Math.sqrt(x + 1);
      return { applied: true, action: `burned cpu ${ms}ms`, detail: { ms, x } };
    },
  };
}

/** kill: terminate the process. Only runs when the troop has allowKill: true. */
export function kill(opts: { code?: number } = {}): Gremlin {
  return {
    name: "kill",
    apply(): StrikeOutcome {
      process.exit(opts.code ?? 1);
    },
  };
}

function tagMatch(tags?: string[]): ((ctx: StrikeContext) => boolean) | undefined {
  if (!tags || tags.length === 0) return undefined;
  const wanted = new Set(tags);
  return (ctx: StrikeContext) => ctx.tags.some((t) => wanted.has(t));
}

export type { Gremlin, Rng };
