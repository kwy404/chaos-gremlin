/**
 * Core types for chaos-gremlin.
 */

/** A deterministic random number generator returning a float in [0, 1). */
export type Rng = () => number;

/** The phase of the call a gremlin can strike at. */
export type Phase = "before" | "after";

/** Context passed to every gremlin on each potential strike. */
export interface StrikeContext {
  /** Free-form labels for this call site, used by match filters. */
  tags: string[];
  /** Optional name of the thing under attack (route, function, host). */
  target?: string;
  /** Whether this strike happens before or after the real work runs. */
  phase: Phase;
  /** Arguments of the wrapped call, when available. */
  args?: unknown[];
  /** Result of the wrapped call, available in the "after" phase. */
  result?: unknown;
  /** Shared bag of data for integrations (e.g. req/res). */
  meta?: Record<string, unknown>;
}

/** What a gremlin did, if anything. */
export interface StrikeOutcome {
  applied: boolean;
  gremlin?: string;
  action?: string;
  detail?: unknown;
  /** When set in the "after" phase, replaces the call result. */
  replaceResult?: { value: unknown };
}

/** A single chaos behaviour. */
export interface Gremlin {
  /** Unique, human readable name, e.g. "latency". */
  name: string;
  /** Phases this gremlin is allowed to run in. Defaults to ["before"]. */
  phases?: Phase[];
  /** Relative weight when several gremlins are eligible. Defaults to 1. */
  weight?: number;
  /** Optional filter. Return false to skip this gremlin for the context. */
  match?: (ctx: StrikeContext) => boolean;
  /** Do the damage. May delay, throw, or mutate. */
  apply: (ctx: StrikeContext, rng: Rng) => Promise<StrikeOutcome> | StrikeOutcome;
}

/** Guards that decide whether chaos is allowed to run at all. */
export interface EnvGuard {
  /** NODE_ENV values where chaos may run. Defaults to dev/test/staging. */
  allow?: string[];
  /** Hard refuse to run when NODE_ENV is one of these. Defaults to ["production"]. */
  block?: string[];
}

/** A simple time window during which chaos is active (local time). */
export interface Schedule {
  /** 0 (Sun) .. 6 (Sat). Empty or omitted means every day. */
  days?: number[];
  /** Start hour, 0..23 inclusive. */
  startHour?: number;
  /** End hour, 0..23 inclusive (exclusive of the hour itself). */
  endHour?: number;
}

export interface Logger {
  info?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
  error?: (...args: unknown[]) => void;
}

/**
 * Injectable dependencies. Everything the engine touches from the outside world
 * is passed in here, so it can be swapped in tests (a fake clock, a fake sleeper)
 * or replaced in production. This is the dependency-injection seam of the troop.
 */
export interface GremlinDeps {
  /** Returns "now" in epoch ms. Default: Date.now. */
  clock?: () => number;
  /** Suspends for `ms`, cancellable via signal. Default: deadlynx delay. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Random source in [0,1). Default: seeded or system RNG. */
  random?: Rng;
}

export interface GremlinOptions {
  /** Master switch. Chaos never runs unless this is true. Default false. */
  enabled?: boolean;
  /** Chance in [0, 1] that an eligible call is attacked. Default 0.1. */
  probability?: number;
  /** Log and emit events but never actually inject faults. Default false. */
  dryRun?: boolean;
  /** Seed for deterministic runs. Omit for real randomness. */
  seed?: number;
  /** Environment safety. */
  env?: EnvGuard;
  /** Only run chaos inside this window. */
  schedule?: Schedule;
  /** Cap how many strikes may land per rolling minute. Default Infinity. */
  maxStrikesPerMinute?: number;
  /** Allow the process-killing gremlin. Off by default on purpose. */
  allowKill?: boolean;
  /** Where to log. Defaults to console; pass null to silence. */
  logger?: Logger | null;
  /** Injected dependencies (clock, sleep, random). For tests and advanced use. */
  deps?: GremlinDeps;
}
