import { test } from "node:test";
import assert from "node:assert/strict";
import { rampage } from "../src/autopilot.js";
import { configFromEnv } from "../src/config.js";

test("autopilot finds the input that breaks a target", async () => {
  // A function with a classic bug: it assumes the input is a non-empty string.
  const parseInitial = (input: unknown) => (input as string).trim()[0]!.toUpperCase();

  const report = await rampage(
    [{ name: "parseInitial", run: parseInitial, samples: ["alice", "bob"] }],
    { edgeCases: true, chaos: false },
  );

  assert.ok(report.runs > 2, "should run more than just the samples");
  assert.ok(report.findings.length > 0, "edge cases should break the buggy function");
  assert.ok(report.findings.every((f) => f.target === "parseInitial"));
});

test("autopilot leaves a hardened target alone", async () => {
  const safe = (input: unknown) => {
    const s = typeof input === "string" ? input : "";
    return s.trim().slice(0, 1).toUpperCase();
  };
  const report = await rampage([{ name: "safe", run: safe, samples: ["x"] }], { edgeCases: true });
  assert.equal(report.findings.length, 0);
  assert.equal(report.survived, report.runs);
});

test("config reads and validates from a fake env", () => {
  const { options, logFile } = configFromEnv({
    GREMLIN_ENABLED: "true",
    GREMLIN_PROBABILITY: "0.25",
    GREMLIN_ENV_ALLOW: "test,staging",
    GREMLIN_MAX_PER_MINUTE: "15",
    GREMLIN_LOG_FILE: "./chaos-logs/out.jsonl",
  });
  assert.equal(options.enabled, true);
  assert.equal(options.probability, 0.25);
  assert.deepEqual(options.env?.allow, ["test", "staging"]);
  assert.equal(options.maxStrikesPerMinute, 15);
  assert.equal(logFile, "./chaos-logs/out.jsonl");
});

test("config defaults to chaos off", () => {
  const { options } = configFromEnv({});
  assert.equal(options.enabled, false);
  assert.equal(options.probability, 0.1);
});
