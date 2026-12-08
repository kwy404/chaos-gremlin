/**
 * chaos-gremlin: a troop of gremlins that break your app on purpose,
 * so you find out what happens before your users do.
 *
 * @packageDocumentation
 */
import { GremlinTroop } from "./gremlin.js";
import { configFromEnv } from "./config.js";
import { logStrikesToFile } from "./log.js";
import type { GremlinOptions } from "./types.js";

export { GremlinTroop } from "./gremlin.js";
export * from "./types.js";
export * from "./gremlins/index.js";
export * from "./troops.js";
export { configFromEnv } from "./config.js";
export { logStrikesToFile, collectStrikes } from "./log.js";
export type { StrikeLogEntry } from "./log.js";
export { expressGremlin } from "./integrations/express.js";
export type { ExpressGremlinOptions } from "./integrations/express.js";
export { wrapFetch } from "./integrations/fetch.js";
export type { FetchGremlinOptions } from "./integrations/fetch.js";
export { mulberry32, systemRng, intBetween } from "./rng.js";
export { inSchedule } from "./schedule.js";
export { rampage } from "./autopilot.js";
export type { RampageTarget, RampageOptions, Finding, FindingKind, RampageReport } from "./autopilot.js";

/** Create a troop. Sugar over `new GremlinTroop(options)`. */
export function createTroop(options?: GremlinOptions): GremlinTroop {
  return new GremlinTroop(options);
}

/**
 * Build a troop straight from environment variables (.env), and wire file
 * logging if GREMLIN_LOG_FILE is set. The quickest way to adopt chaos-gremlin.
 */
export function troopFromEnv(source?: Record<string, string | undefined>): GremlinTroop {
  const { options, logFile } = configFromEnv(source);
  const troop = new GremlinTroop(options);
  if (logFile) logStrikesToFile(troop, logFile);
  return troop;
}
