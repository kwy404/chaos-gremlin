import { casesFor, values } from "edgegoat";
import { withTimeout, isTimeoutError } from "deadlynx";
import { serialize } from "faultferry";
import { GremlinTroop } from "./gremlin.js";
import { simianArmy } from "./troops.js";
import type { Gremlin } from "./types.js";

/** One thing autopilot should try to break. It runs on your OWN code. */
export interface RampageTarget {
  name: string;
  /** The function under attack. Receives one input at a time. */
  run: (input: unknown) => unknown | Promise<unknown>;
  /** Seed values. Autopilot derives edge cases from the first sample's type. */
  samples?: unknown[];
}

export interface RampageOptions {
  /** Add edgegoat edge-case inputs derived from your samples. Default true. */
  edgeCases?: boolean;
  /** Also inject chaos faults while fuzzing, to stack the odds. Default false. */
  chaos?: boolean;
  /** Gremlins to use when chaos is on. Default: the full simian army. */
  gremlins?: Gremlin[];
  /** Per-call timeout in ms. A call that exceeds it is a finding. Default 2000. */
  timeoutMs?: number;
  /** Deterministic seed for the chaos troop. */
  seed?: number;
  /** Called as each finding is discovered. */
  onFinding?: (finding: Finding) => void;
}

export type FindingKind = "throw" | "timeout";

export interface Finding {
  target: string;
  kind: FindingKind;
  input: unknown;
  inputLabel?: string;
  error: unknown;
}

export interface RampageReport {
  targets: number;
  runs: number;
  survived: number;
  findings: Finding[];
  durationMs: number;
}

interface LabeledInput {
  value: unknown;
  label?: string;
}

function inputsFor(target: RampageTarget, useEdge: boolean): LabeledInput[] {
  const out: LabeledInput[] = (target.samples ?? [undefined]).map((value) => ({ value }));
  if (useEdge && target.samples && target.samples.length > 0) {
    const sample = target.samples[0];
    try {
      const cases = casesFor(sample as never);
      for (const c of cases) out.push({ value: (c as { value: unknown }).value, label: (c as { label?: string }).label });
      // keep this quiet if edgegoat cannot derive cases for the type
      void values;
    } catch {
      /* type without a generator: just use the samples */
    }
  }
  return out;
}

/**
 * Autopilot. Point it at functions in YOUR app and it hammers each one with
 * edge-case inputs (via edgegoat) and, optionally, injected chaos, recording
 * every input that makes a target throw or hang. It never touches anything you
 * did not hand it. The result is a plain report of what broke.
 */
export async function rampage(
  targets: RampageTarget[],
  options: RampageOptions = {},
): Promise<RampageReport> {
  const edge = options.edgeCases ?? true;
  const timeoutMs = options.timeoutMs ?? 2000;
  const findings: Finding[] = [];
  let runs = 0;
  let survived = 0;
  const started = Date.now();

  let attack: ((v: unknown) => Promise<unknown>) | null = null;
  if (options.chaos) {
    const troop = new GremlinTroop({ enabled: true, probability: 0.4, seed: options.seed, env: { allow: [], block: [] } });
    troop.use(...(options.gremlins ?? simianArmy()));
    attack = troop.wrap(async (v: unknown) => v, { target: "autopilot" });
  }

  for (const target of targets) {
    for (const input of inputsFor(target, edge)) {
      runs++;
      try {
        await withTimeout(async () => {
          if (attack) await attack(input.value);
          return target.run(input.value);
        }, timeoutMs);
        survived++;
      } catch (err) {
        const kind: FindingKind = isTimeoutError(err) ? "timeout" : "throw";
        const finding: Finding = {
          target: target.name,
          kind,
          input: input.value,
          inputLabel: input.label,
          error: serialize(err),
        };
        findings.push(finding);
        options.onFinding?.(finding);
      }
    }
  }

  return { targets: targets.length, runs, survived, findings, durationMs: Date.now() - started };
}
