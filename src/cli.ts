#!/usr/bin/env node
import { detect } from "ttyhawk";
import { configFromEnv } from "./config.js";
import { createTroop } from "./index.js";
import { chaosMonkey } from "./troops.js";

const caps = detect(process.stdout);
const color = caps.colorLevel > 0;
const uni = caps.unicode;

const C = {
  reset: color ? "\x1b[0m" : "",
  dim: color ? "\x1b[2m" : "",
  bold: color ? "\x1b[1m" : "",
  red: color ? "\x1b[38;5;203m" : "",
  green: color ? "\x1b[38;5;114m" : "",
  amber: color ? "\x1b[38;5;215m" : "",
  violet: color ? "\x1b[38;5;141m" : "",
  gray: color ? "\x1b[38;5;245m" : "",
};

const box = uni
  ? { tl: "\u256d", tr: "\u256e", bl: "\u2570", br: "\u256f", h: "\u2500", v: "\u2502" }
  : { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|" };

function paint(s: string, c: string): string {
  return color ? c + s + C.reset : s;
}

const MASCOT = [
  "        ,     ,",
  "       (\\____/)",
  "        (_oo_)      chaos-gremlin",
  "         (O)        break it on purpose",
  "       __||__    \\)",
  "    []/______\\[] /",
  "    / \\______/ \\/",
  "  /    /__\\",
  " (\\   /____\\",
];

function banner(): void {
  const art = MASCOT.map((l) => paint(l, C.violet)).join("\n");
  process.stdout.write("\n" + art + "\n\n");
}

function frame(title: string, lines: string[]): void {
  const width = Math.max(title.length + 2, ...lines.map((l) => stripAnsi(l).length)) + 2;
  const top = box.tl + box.h + " " + paint(title, C.bold) + " " + box.h.repeat(Math.max(0, width - title.length - 3)) + box.tr;
  process.stdout.write(paint(top, C.gray) + "\n");
  for (const l of lines) {
    const pad = " ".repeat(Math.max(0, width - stripAnsi(l).length - 1));
    process.stdout.write(paint(box.v, C.gray) + " " + l + pad + paint(box.v, C.gray) + "\n");
  }
  process.stdout.write(paint(box.bl + box.h.repeat(width + 1) + box.br, C.gray) + "\n");
}

function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, "");
}

function doctor(): void {
  banner();
  const { options, logFile } = configFromEnv();
  const nodeEnv = process.env.NODE_ENV ?? "development";
  const blocked = options.env?.block?.includes(nodeEnv.toLowerCase());
  const allowed = !blocked && (options.env?.allow?.includes(nodeEnv.toLowerCase()) ?? true);
  const willRun = options.enabled && allowed;

  frame("doctor", [
    `${paint("NODE_ENV", C.gray)}        ${nodeEnv}`,
    `${paint("enabled", C.gray)}         ${options.enabled ? paint("yes", C.green) : paint("no", C.red)}`,
    `${paint("probability", C.gray)}     ${options.probability}`,
    `${paint("dry run", C.gray)}         ${options.dryRun ? "yes" : "no"}`,
    `${paint("env allows", C.gray)}      ${allowed ? paint("yes", C.green) : paint("no (safe)", C.amber)}`,
    `${paint("kill gremlin", C.gray)}    ${options.allowKill ? paint("ARMED", C.red) : "off"}`,
    `${paint("log file", C.gray)}        ${logFile ?? paint("none", C.dim)}`,
    "",
    willRun
      ? paint("chaos WOULD run in this environment", C.amber)
      : paint("chaos would NOT run here", C.green),
  ]);
}

async function demo(): Promise<void> {
  banner();
  process.stdout.write(paint("Running a live demo: 12 calls, 50% chaos.\n\n", C.dim));
  const troop = createTroop({ enabled: true, probability: 0.5, seed: 7, env: { allow: [] } })
    .enable()
    .use(...chaosMonkey());
  // allow any NODE_ENV for the demo
  (troop as unknown as { opts: { env: { allow: string[]; block: string[] } } }).opts.env = {
    allow: [],
    block: [],
  };

  const work = troop.wrap(async (n: number) => `ok#${n}`, { target: "demo" });
  let ok = 0;
  let hit = 0;
  for (let i = 1; i <= 12; i++) {
    const start = Date.now();
    try {
      const r = await work(i);
      const ms = Date.now() - start;
      ok++;
      process.stdout.write(
        `  ${paint(box.v, C.green)} call ${String(i).padStart(2)} ${paint(String(r), C.green)} ${paint(`(${ms}ms)`, C.dim)}\n`,
      );
    } catch (err) {
      hit++;
      const name = err instanceof Error ? err.message : String(err);
      process.stdout.write(`  ${paint(box.v, C.red)} call ${String(i).padStart(2)} ${paint("struck", C.red)} ${paint(name, C.dim)}\n`);
    }
  }
  process.stdout.write(
    "\n" + paint(`survived ${ok}, struck ${hit}`, C.bold) + paint("  (this is the point)\n", C.dim),
  );
}

function help(): void {
  banner();
  frame("usage", [
    `${paint("gremlin doctor", C.amber)}   check if chaos would run in this environment`,
    `${paint("gremlin demo", C.amber)}     run a live demonstration of the troop`,
    `${paint("gremlin version", C.amber)}  print the version`,
    `${paint("gremlin help", C.amber)}     show this`,
    "",
    paint("Config comes from your .env. See .env.example.", C.dim),
  ]);
}

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? "help";
  switch (cmd) {
    case "doctor":
    case "status":
      return doctor();
    case "demo":
      return demo();
    case "version":
    case "-v":
    case "--version":
      process.stdout.write("chaos-gremlin 0.1.0\n");
      return;
    default:
      return help();
  }
}

main().catch((err) => {
  process.stderr.write(String(err instanceof Error ? err.stack : err) + "\n");
  process.exit(1);
});
