/**
 * Zero-config autostart. Import this once and chaos-gremlin wires itself up
 * from your .env: it builds the troop, arms the default simian army, starts
 * file logging if a log file is set, and wraps global fetch, all without you
 * writing any code. It still does nothing unless GREMLIN_ENABLED is true and
 * NODE_ENV is allowed, so importing it in production is safe.
 *
 *   import "chaos-gremlin/auto";
 *
 * The configured troop is also exposed as the default export and on
 * globalThis.__chaosGremlin, so you can reach it when you need to.
 */
import { troopFromEnv } from "./index.js";
import { simianArmy } from "./troops.js";
import { wrapFetch } from "./integrations/fetch.js";
import type { GremlinTroop } from "./gremlin.js";

const troop: GremlinTroop = troopFromEnv();

if (troop.config.gremlins.length === 0) {
  troop.use(...simianArmy());
}

if (troop.config.enabled) {
  wrapFetch(troop, undefined, { tags: ["fetch", "network", "auto"] });
  troop.config.logger?.info?.("[gremlin] autostart armed from .env");
}

(globalThis as unknown as { __chaosGremlin?: GremlinTroop }).__chaosGremlin = troop;

export default troop;
