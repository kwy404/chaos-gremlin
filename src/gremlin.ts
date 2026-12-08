import { EventEmitter } from "node:events";
import type {
  Gremlin,
  GremlinOptions,
  Logger,
  Phase,
  Rng,
  StrikeContext,
  StrikeOutcome,
} from "./types.js";
import { mulberry32, systemRng } from "./rng.js";
import { inSchedule } from "./schedule.js";

const DEFAULT_ALLOW = ["development", "dev", "test", "staging", "local"];
const DEFAULT_BLOCK = ["production", "prod"];

type Reason =
  | "disabled"
  | "env-blocked"
  | "off-schedule"
  | "rate-limited"
  | "no-gremlin"
  | "probability";

export interface GremlinEvents {
  strike: (outcome: StrikeOutcome, ctx: StrikeContext) => void;
  skip: (reason: Reason, ctx: StrikeContext) => void;
}

/**
 * The troop leader. Holds the registered gremlins and all the safety rails,
 * and decides, on every call, whether and how to inject a fault.
 */
export class GremlinTroop extends EventEmitter {
  private opts: Required<Omit<GremlinOptions, "seed" | "schedule" | "logger">> &
    Pick<GremlinOptions, "seed" | "schedule" | "logger">;
  private gremlins: Gremlin[] = [];
  private rng: Rng;
  private strikeTimes: number[] = [];
  private readonly log: Logger;
  /** Injected clock, defaults to Date.now. */
  private readonly clock: () => number;

  constructor(options: GremlinOptions = {}) {
    super();
    this.opts = {
      enabled: options.enabled ?? false,
      probability: clamp01(options.probability ?? 0.1),
      dryRun: options.dryRun ?? false,
      env: {
        allow: options.env?.allow ?? DEFAULT_ALLOW,
        block: options.env?.block ?? DEFAULT_BLOCK,
      },
      maxStrikesPerMinute: options.maxStrikesPerMinute ?? Infinity,
      allowKill: options.allowKill ?? false,
      seed: options.seed,
      schedule: options.schedule,
      logger: options.logger === undefined ? console : options.logger,
    };
    this.rng =
      options.deps?.random ??
      (typeof options.seed === "number" ? mulberry32(options.seed) : systemRng);
    this.clock = options.deps?.clock ?? Date.now;
    this.log = this.opts.logger ?? {};
  }

  /** Register one or more gremlins. Returns `this` for chaining. */
  use(...gremlins: Gremlin[]): this {
    for (const g of gremlins) {
      if (g.name === "kill" && !this.opts.allowKill) {
        this.log.warn?.("[gremlin] 'kill' gremlin ignored: set allowKill:true to enable it");
        continue;
      }
      this.gremlins.push(g);
    }
    return this;
  }

  enable(): this {
    this.opts.enabled = true;
    return this;
  }

  disable(): this {
    this.opts.enabled = false;
    return this;
  }

  /** Current, resolved configuration (read only). */
  get config() {
    return { ...this.opts, gremlins: this.gremlins.map((g) => g.name) };
  }

  private envAllows(): boolean {
    const nodeEnv = (process.env.NODE_ENV ?? "development").toLowerCase();
    if (this.opts.env.block?.includes(nodeEnv)) return false;
    if (this.opts.env.allow && this.opts.env.allow.length > 0) {
      return this.opts.env.allow.includes(nodeEnv);
    }
    return true;
  }

  private underRateLimit(now: number): boolean {
    if (this.opts.maxStrikesPerMinute === Infinity) return true;
    const cutoff = now - 60_000;
    this.strikeTimes = this.strikeTimes.filter((t) => t > cutoff);
    return this.strikeTimes.length < this.opts.maxStrikesPerMinute;
  }

  private eligible(ctx: StrikeContext): Gremlin[] {
    const phase = ctx.phase;
    return this.gremlins.filter((g) => {
      const phases: Phase[] = g.phases ?? ["before"];
      if (!phases.includes(phase)) return false;
      if (g.match && !g.match(ctx)) return false;
      return true;
    });
  }

  private pick(pool: Gremlin[]): Gremlin {
    const total = pool.reduce((sum, g) => sum + (g.weight ?? 1), 0);
    let roll = this.rng() * total;
    for (const g of pool) {
      roll -= g.weight ?? 1;
      if (roll <= 0) return g;
    }
    return pool[pool.length - 1];
  }

  /**
   * The core decision. Given a context, maybe inject a fault.
   * Resolves with the outcome; may reject or delay if a gremlin says so.
   */
  async attack(ctx: StrikeContext): Promise<StrikeOutcome> {
    const skip = (reason: Reason): StrikeOutcome => {
      this.emit("skip", reason, ctx);
      return { applied: false, action: reason };
    };

    if (!this.opts.enabled) return skip("disabled");
    if (!this.envAllows()) return skip("env-blocked");
    if (!inSchedule(this.opts.schedule, new Date(this.clock()))) return skip("off-schedule");

    const pool = this.eligible(ctx);
    if (pool.length === 0) return skip("no-gremlin");
    if (this.rng() >= this.opts.probability) return skip("probability");

    const now = this.clock();
    if (!this.underRateLimit(now)) return skip("rate-limited");

    const gremlin = this.pick(pool);

    if (this.opts.dryRun) {
      const outcome: StrikeOutcome = {
        applied: false,
        gremlin: gremlin.name,
        action: "dry-run",
      };
      this.log.info?.(`[gremlin] (dry-run) would strike with '${gremlin.name}'`, ctx.target ?? "");
      this.emit("strike", outcome, ctx);
      return outcome;
    }

    this.strikeTimes.push(now);
    try {
      const outcome = await gremlin.apply(ctx, this.rng);
      if (!outcome.gremlin) outcome.gremlin = gremlin.name;
      if (outcome.applied) {
        this.log.warn?.(`[gremlin] '${gremlin.name}' struck`, ctx.target ?? "", outcome.action ?? "");
        this.emit("strike", outcome, ctx);
      }
      return outcome;
    } catch (err) {
      const outcome: StrikeOutcome = {
        applied: true,
        gremlin: gremlin.name,
        action: "throw",
        detail: err,
      };
      this.log.warn?.(`[gremlin] '${gremlin.name}' threw`, ctx.target ?? "");
      this.emit("strike", outcome, ctx);
      throw err;
    }
  }

  /**
   * Wrap an async (or sync) function so each call may be attacked, both before
   * it runs and after it returns (to corrupt the result). The wrapped function
   * keeps the original signature.
   */
  wrap<A extends unknown[], R>(
    fn: (...args: A) => R | Promise<R>,
    opts: { tags?: string[]; target?: string } = {},
  ): (...args: A) => Promise<R> {
    const self = this;
    const target = opts.target ?? fn.name ?? "anonymous";
    return async function wrapped(...args: A): Promise<R> {
      const base: StrikeContext = {
        tags: opts.tags ?? [],
        target,
        phase: "before",
        args,
      };
      const before = await self.attack(base);
      if (before.replaceResult) return before.replaceResult.value as R;

      const result = (await fn(...args)) as R;

      const after = await self.attack({ ...base, phase: "after", result });
      if (after.replaceResult) return after.replaceResult.value as R;
      return result;
    };
  }

  /** Reset internal counters (useful between tests). */
  reset(): this {
    this.strikeTimes = [];
    if (typeof this.opts.seed === "number") this.rng = mulberry32(this.opts.seed);
    return this;
  }
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}
