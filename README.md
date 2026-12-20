<p align="center"><a href="https://github.com/sponsors/kwy404"><img src="https://img.shields.io/badge/Sponsor-kwy404-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor kwy404 on GitHub"></a></p>

<p align="center">
  <a href="https://kwy404.github.io/chaos-gremlin/">
    <img src="https://cdn.jsdelivr.net/gh/kwy404/chaos-gremlin@main/docs/assets/banner.svg" alt="chaos-gremlin: break it on purpose, before your users do" width="820">
  </a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/chaos-gremlin"><img src="https://img.shields.io/npm/v/chaos-gremlin.svg?label=npm&color=19c35a" alt="npm version"></a>
  <a href="https://github.com/kwy404/chaos-gremlin/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/chaos-gremlin.svg?color=19c35a" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/tests-130%20passing-19c35a" alt="130 tests passing">
  <img src="https://img.shields.io/badge/deps-zero%20third%20party-19c35a" alt="zero third-party deps">
</p>

<p align="center">
  <b><a href="https://kwy404.github.io/chaos-gremlin/">Website</a></b> &middot;
  <a href="https://www.npmjs.com/package/chaos-gremlin">npm</a> &middot;
  <a href="./README.pt-BR.md">Portugues</a> &middot;
  <a href="./README.es.md">Espanol</a>
</p>

# chaos-gremlin

Chaos engineering for Node and TypeScript. A troop of gremlins that break your app on purpose, so you find out what happens before your users do. Netflix Simian Army style fault injection with real safety rails, an autopilot that fuzzes your own code, Express and fetch integrations, and a terminal CLI.

Zero third party dependencies: it runs on a small set of focused libraries from the same author.

Read this in other languages: [Portugues](./README.pt-BR.md) and [Espanol](./README.es.md).

```bash
npm install chaos-gremlin
```

## Why

Your app works on your machine. The real question is what it does when the database is slow, a dependency times out, a socket drops, or memory runs hot. chaos-gremlin injects exactly those failures, on purpose and under control, so you can watch your retries, timeouts and fallbacks actually work.

## Safety first

Nothing ever runs unless you opt in. By default the troop is disabled, it refuses to run when `NODE_ENV` is production, it only attacks a fraction of calls, and it can be limited to a time window and a rate.

## Quick start

```ts
import { createTroop, chaosMonkey } from "chaos-gremlin";

const troop = createTroop({
  enabled: true,
  probability: 0.2, // attack one call in five
  env: { allow: ["development", "staging"], block: ["production"] },
}).use(...chaosMonkey());

// Wrap any function. The wrapped version may be slow, may throw, may be fine.
const getUser = troop.wrap(async (id: string) => db.users.find(id), { tags: ["db"] });

await getUser("42"); // sometimes slow, sometimes throws, so your callers get tested
```

## Zero config

Add one import and configure everything from `.env`:

```ts
import "chaos-gremlin/auto";
```

It reads `.env`, arms the default troop, wraps global `fetch`, and starts logging. It still does nothing unless `GREMLIN_ENABLED=true` and the environment is allowed, so it is safe to leave in.

## The gremlins

Each gremlin injects one kind of failure:

- `latency` makes a call slow
- `exception` throws a real Error
- `reject` rejects with a non Error value
- `timeout` throws a TimeoutError
- `blackhole` hangs the call
- `disconnect` throws a connection reset
- `mutate` corrupts the returned value
- `memory` holds megabytes to simulate a leak
- `cpu` burns the CPU in a busy loop
- `kill` terminates the process (only when you pass `allowKill: true`)

Preset troops, in the spirit of the Simian Army: `latencyMonkey`, `chaosMonkey`, `networkChaos`, `resourceChaos`, `simianArmy`.

## Autopilot

Point it at functions in your own app and it hammers each one with edge case inputs and optional chaos, then reports what broke. It only touches what you hand it.

```ts
import { rampage } from "chaos-gremlin";

const report = await rampage([
  { name: "parsePrice", run: parsePrice, samples: ["10.00", "1,99"] },
]);

console.log(report.findings); // every input that threw or hung
```

## Express

```ts
import { expressGremlin } from "chaos-gremlin";
app.use("/api", expressGremlin(troop, { failStatus: 503 }));
```

## fetch

```ts
import { wrapFetch } from "chaos-gremlin";
wrapFetch(troop, undefined, { only: ["api.internal"] }); // patches global fetch
```

## CLI

```bash
npx gremlin doctor   # is chaos allowed to run here?
npx gremlin demo     # watch the troop strike a demo function
```

## Configuration

Every option can come from the environment. See `.env.example`. Key variables: `GREMLIN_ENABLED`, `GREMLIN_PROBABILITY`, `GREMLIN_DRY_RUN`, `GREMLIN_SEED`, `GREMLIN_ENV_ALLOW`, `GREMLIN_ENV_BLOCK`, `GREMLIN_MAX_PER_MINUTE`, `GREMLIN_ALLOW_KILL`, `GREMLIN_SCHEDULE_DAYS`, `GREMLIN_SCHEDULE_START`, `GREMLIN_SCHEDULE_END`, `GREMLIN_LOG_FILE`.

## Built on

deadlynx (timeouts and delays), faultferry (error serialization), lockbadger (cross process log locks), envyak (typed env config), ttyhawk (terminal capabilities), and edgegoat (edge cases for the autopilot).

## License

MIT, kwy404.
