import type { Gremlin } from "./types.js";
import {
  latency,
  exception,
  reject,
  timeout,
  disconnect,
  cpu,
  memory,
} from "./gremlins/index.js";

/**
 * Preset troops, in the spirit of Netflix's Simian Army. Each returns an array
 * of gremlins you can hand straight to `troop.use(...)`.
 */

/** Just slowness. The gentlest troop, good for a first run in staging. */
export function latencyMonkey(opts: { min?: number; max?: number } = {}): Gremlin[] {
  return [latency({ min: opts.min ?? 300, max: opts.max ?? 3000 })];
}

/** The classic: random latency plus the occasional thrown error. */
export function chaosMonkey(): Gremlin[] {
  return [
    latency({ min: 150, max: 1500 }),
    exception({ message: "chaos-gremlin: the monkey struck" }),
    reject(),
  ];
}

/** Network nastiness: timeouts and connection resets. */
export function networkChaos(): Gremlin[] {
  return [timeout(), disconnect(), latency({ min: 500, max: 4000 })];
}

/** Resource pressure: CPU burn and memory hold. */
export function resourceChaos(): Gremlin[] {
  return [cpu({ ms: 200 }), memory({ mb: 48, holdMs: 4000 })];
}

/** The whole army. Everything short of killing the process. */
export function simianArmy(): Gremlin[] {
  return [
    latency({ min: 150, max: 2500 }),
    exception(),
    reject(),
    timeout(),
    disconnect(),
    cpu({ ms: 150 }),
    memory({ mb: 32, holdMs: 3000 }),
  ];
}
