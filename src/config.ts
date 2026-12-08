import { env, bool, num, int, str, oneOf, list } from "envyak";
import type { GremlinOptions } from "./types.js";

/**
 * Read troop options from environment variables, validated and typed with
 * envyak. Everything has a safe default, so a missing .env means "chaos off".
 *
 * Recognised variables (see .env.example):
 *   GREMLIN_ENABLED, GREMLIN_PROBABILITY, GREMLIN_DRY_RUN, GREMLIN_SEED,
 *   GREMLIN_ENV_ALLOW, GREMLIN_ENV_BLOCK, GREMLIN_MAX_PER_MINUTE,
 *   GREMLIN_ALLOW_KILL, GREMLIN_SCHEDULE_DAYS, GREMLIN_SCHEDULE_START,
 *   GREMLIN_SCHEDULE_END, GREMLIN_LOG_FILE
 */
export function configFromEnv(source: Record<string, string | undefined> = process.env): {
  options: GremlinOptions;
  logFile?: string;
} {
  const c = env(
    {
      GREMLIN_ENABLED: bool({ default: false }),
      GREMLIN_PROBABILITY: num({ default: 0.1, min: 0, max: 1 }),
      GREMLIN_DRY_RUN: bool({ default: false }),
      GREMLIN_SEED: int({ optional: true }),
      GREMLIN_ENV_ALLOW: list(str(), {
        default: ["development", "dev", "test", "staging", "local"],
      }),
      GREMLIN_ENV_BLOCK: list(str(), { default: ["production", "prod"] }),
      GREMLIN_MAX_PER_MINUTE: int({ optional: true, min: 1 }),
      GREMLIN_ALLOW_KILL: bool({ default: false }),
      GREMLIN_SCHEDULE_DAYS: str({ optional: true }),
      GREMLIN_SCHEDULE_START: int({ optional: true, min: 0, max: 23 }),
      GREMLIN_SCHEDULE_END: int({ optional: true, min: 0, max: 23 }),
      GREMLIN_LOG_FILE: str({ optional: true }),
    },
    { source },
  );

  const scheduleDays = c.GREMLIN_SCHEDULE_DAYS
    ? c.GREMLIN_SCHEDULE_DAYS.split(",").map((d) => Number(d.trim())).filter((n) => !Number.isNaN(n))
    : undefined;

  const hasSchedule =
    scheduleDays !== undefined ||
    c.GREMLIN_SCHEDULE_START !== undefined ||
    c.GREMLIN_SCHEDULE_END !== undefined;

  const options: GremlinOptions = {
    enabled: c.GREMLIN_ENABLED,
    probability: c.GREMLIN_PROBABILITY,
    dryRun: c.GREMLIN_DRY_RUN,
    seed: c.GREMLIN_SEED,
    env: { allow: [...c.GREMLIN_ENV_ALLOW], block: [...c.GREMLIN_ENV_BLOCK] },
    maxStrikesPerMinute: c.GREMLIN_MAX_PER_MINUTE ?? Infinity,
    allowKill: c.GREMLIN_ALLOW_KILL,
    schedule: hasSchedule
      ? {
          days: scheduleDays,
          startHour: c.GREMLIN_SCHEDULE_START,
          endHour: c.GREMLIN_SCHEDULE_END,
        }
      : undefined,
  };

  return { options, logFile: c.GREMLIN_LOG_FILE };
}
