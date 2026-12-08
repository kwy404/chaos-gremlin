import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { serialize } from "faultferry";
import { withLock } from "lockbadger";
import type { GremlinTroop } from "./gremlin.js";
import type { StrikeContext, StrikeOutcome } from "./types.js";

export interface StrikeLogEntry {
  at: string;
  gremlin?: string;
  target?: string;
  tags: string[];
  phase: string;
  action?: string;
  detail?: unknown;
}

/**
 * Attach a file logger to a troop. Every strike is appended as one JSON line
 * (JSONL). The injected error (if any) is serialized exactly with faultferry,
 * and writes are guarded with a lockbadger cross-process lock so concurrent
 * workers never corrupt the file. Returns a function that detaches the logger.
 */
export function logStrikesToFile(troop: GremlinTroop, file: string): () => void {
  let ready: Promise<void> | null = null;
  const ensureDir = () => (ready ??= mkdir(dirname(file), { recursive: true }).then(() => undefined));

  const onStrike = (outcome: StrikeOutcome, ctx: StrikeContext) => {
    const entry: StrikeLogEntry = {
      at: new Date().toISOString(),
      gremlin: outcome.gremlin,
      target: ctx.target,
      tags: ctx.tags,
      phase: ctx.phase,
      action: outcome.action,
      detail: outcome.detail === undefined ? undefined : serialize(outcome.detail),
    };
    const line = JSON.stringify(entry) + "\n";
    void ensureDir()
      .then(() => withLock(`${file}.lock`, () => appendFile(file, line, "utf8")))
      .catch(() => {
        /* never let logging break the app under test */
      });
  };

  troop.on("strike", onStrike);
  return () => troop.off("strike", onStrike);
}

/** Collect strikes in memory. Handy for assertions in tests and dashboards. */
export function collectStrikes(troop: GremlinTroop): {
  entries: StrikeLogEntry[];
  stop: () => void;
} {
  const entries: StrikeLogEntry[] = [];
  const onStrike = (outcome: StrikeOutcome, ctx: StrikeContext) => {
    entries.push({
      at: new Date().toISOString(),
      gremlin: outcome.gremlin,
      target: ctx.target,
      tags: ctx.tags,
      phase: ctx.phase,
      action: outcome.action,
    });
  };
  troop.on("strike", onStrike);
  return { entries, stop: () => troop.off("strike", onStrike) };
}
