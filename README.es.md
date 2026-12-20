<p align="center"><a href="https://github.com/sponsors/kwy404"><img src="https://img.shields.io/badge/Sponsor-kwy404-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor kwy404 on GitHub"></a></p>

# chaos-gremlin

Ingenieria del caos para Node y TypeScript. Una tropa de gremlins que rompe tu app a proposito, para que descubras que pasa antes que tus usuarios. Inyeccion de fallos al estilo Simian Army de Netflix, con barreras de seguridad reales, un autopilot que hace fuzzing de tu propio codigo, integraciones con Express y fetch, y una CLI de terminal.

Cero dependencias de terceros: corre sobre un conjunto pequeno de librerias enfocadas del mismo autor.

Leelo en otros idiomas: [English](./README.md) y [Portugues](./README.pt-BR.md).

```bash
npm install chaos-gremlin
```

## Por que

Tu app funciona en tu maquina. La pregunta real es que hace cuando la base de datos va lenta, una dependencia agota el tiempo, un socket se cae o la memoria se calienta. chaos-gremlin inyecta justo esos fallos, a proposito y bajo control, para que veas tus reintentos, timeouts y fallbacks funcionando de verdad.

## Seguridad primero

Nada se ejecuta sin que lo permitas. Por defecto la tropa esta desactivada, se niega a correr cuando `NODE_ENV` es produccion, ataca solo una fraccion de las llamadas y puede limitarse a una ventana horaria y a una tasa.

## Inicio rapido

```ts
import { createTroop, chaosMonkey } from "chaos-gremlin";

const troop = createTroop({
  enabled: true,
  probability: 0.2, // ataca una llamada de cada cinco
  env: { allow: ["development", "staging"], block: ["production"] },
}).use(...chaosMonkey());

const getUser = troop.wrap(async (id: string) => db.users.find(id), { tags: ["db"] });
await getUser("42");
```

## Sin configuracion

```ts
import "chaos-gremlin/auto";
```

Lee el `.env`, arma la tropa, envuelve el `fetch` global y empieza a registrar. Aun asi no hace nada sin `GREMLIN_ENABLED=true` y un entorno permitido.

## Los gremlins

- `latency` vuelve lenta la llamada
- `exception` lanza un Error real
- `reject` rechaza con un valor que no es Error
- `timeout` lanza un TimeoutError
- `blackhole` cuelga la llamada
- `disconnect` lanza un error de conexion caida
- `mutate` corrompe el valor devuelto
- `memory` retiene megabytes para simular una fuga
- `cpu` quema la CPU en un bucle
- `kill` termina el proceso (solo con `allowKill: true`)

Tropas listas: `latencyMonkey`, `chaosMonkey`, `networkChaos`, `resourceChaos`, `simianArmy`.

## Autopilot

Apuntalo a funciones de tu propia app y bombardea cada una con entradas limite y caos opcional, luego informa que se rompio. Solo toca lo que le entregas.

```ts
import { rampage } from "chaos-gremlin";
const report = await rampage([{ name: "parsePrice", run: parsePrice, samples: ["10.00"] }]);
```

## Integraciones

Express con `expressGremlin(troop)` y `fetch` con `wrapFetch(troop)`. CLI: `npx gremlin doctor` y `npx gremlin demo`. Configuracion por `.env`, ver `.env.example`.

## Construida sobre

deadlynx, faultferry, lockbadger, envyak, ttyhawk y edgegoat.

## Licencia

MIT, kwy404.
