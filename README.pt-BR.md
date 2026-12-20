<p align="center"><a href="https://github.com/sponsors/kwy404"><img src="https://img.shields.io/badge/Sponsor-kwy404-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor kwy404 on GitHub"></a></p>

# chaos-gremlin

Engenharia do caos para Node e TypeScript. Uma tropa de gremlins que quebra seu app de proposito, pra voce descobrir o que acontece antes dos seus usuarios descobrirem. Injecao de falhas no estilo Simian Army da Netflix, com trava de seguranca de verdade, um autopilot que fuzza o seu proprio codigo, integracoes com Express e fetch, e um CLI de terminal.

Zero dependencia de terceiros: roda sobre um conjunto pequeno de libs focadas do mesmo autor.

Leia em outros idiomas: [English](./README.md) e [Espanol](./README.es.md).

```bash
npm install chaos-gremlin
```

## Por que

Seu app funciona na sua maquina. A pergunta de verdade e o que ele faz quando o banco fica lento, uma dependencia estoura o tempo, um socket cai ou a memoria aperta. A chaos-gremlin injeta exatamente essas falhas, de proposito e sob controle, pra voce ver seus retries, timeouts e fallbacks funcionando de verdade.

## Seguranca primeiro

Nada roda sem voce permitir. Por padrao a tropa vem desligada, recusa rodar quando `NODE_ENV` e producao, ataca so uma fracao das chamadas e pode ser limitada a uma janela de horario e a uma taxa.

## Comeco rapido

```ts
import { createTroop, chaosMonkey } from "chaos-gremlin";

const troop = createTroop({
  enabled: true,
  probability: 0.2, // ataca uma chamada em cada cinco
  env: { allow: ["development", "staging"], block: ["production"] },
}).use(...chaosMonkey());

// Embrulhe qualquer funcao. A versao embrulhada pode ficar lenta, estourar, ou passar.
const getUser = troop.wrap(async (id: string) => db.users.find(id), { tags: ["db"] });

await getUser("42");
```

## Sem configuracao

```ts
import "chaos-gremlin/auto";
```

Le o `.env`, arma a tropa, embrulha o `fetch` global e comeca a logar. Mesmo assim nao faz nada sem `GREMLIN_ENABLED=true` e ambiente permitido, entao e seguro deixar ligado.

## Os gremlins

Cada gremlin injeta um tipo de falha:

- `latency` deixa a chamada lenta
- `exception` lanca um Error de verdade
- `reject` rejeita com um valor que nao e Error
- `timeout` lanca um TimeoutError
- `blackhole` trava a chamada
- `disconnect` lanca um erro de conexao caida
- `mutate` corrompe o valor retornado
- `memory` segura megabytes pra simular vazamento
- `cpu` queima a CPU num laco
- `kill` encerra o processo (so com `allowKill: true`)

Tropas prontas, no espirito do Simian Army: `latencyMonkey`, `chaosMonkey`, `networkChaos`, `resourceChaos`, `simianArmy`.

## Autopilot

Aponte pra funcoes do seu proprio app e ela bombardeia cada uma com entradas malandras e caos opcional, e depois diz o que quebrou. So mexe no que voce entregar.

```ts
import { rampage } from "chaos-gremlin";

const report = await rampage([
  { name: "parsePrice", run: parsePrice, samples: ["10.00", "1,99"] },
]);

console.log(report.findings); // toda entrada que estourou ou travou
```

## Express

```ts
import { expressGremlin } from "chaos-gremlin";
app.use("/api", expressGremlin(troop, { failStatus: 503 }));
```

## fetch

```ts
import { wrapFetch } from "chaos-gremlin";
wrapFetch(troop, undefined, { only: ["api.internal"] }); // embrulha o fetch global
```

## CLI

```bash
npx gremlin doctor   # o caos pode rodar aqui?
npx gremlin demo     # veja a tropa atacar uma funcao de demonstracao
```

## Configuracao

Toda opcao pode vir do ambiente. Veja `.env.example`. Variaveis principais: `GREMLIN_ENABLED`, `GREMLIN_PROBABILITY`, `GREMLIN_DRY_RUN`, `GREMLIN_SEED`, `GREMLIN_ENV_ALLOW`, `GREMLIN_ENV_BLOCK`, `GREMLIN_MAX_PER_MINUTE`, `GREMLIN_ALLOW_KILL`, `GREMLIN_SCHEDULE_DAYS`, `GREMLIN_SCHEDULE_START`, `GREMLIN_SCHEDULE_END`, `GREMLIN_LOG_FILE`.

## Construida sobre

deadlynx (timeouts e delays), faultferry (serializacao de erros), lockbadger (lock de log entre processos), envyak (config de ambiente tipada), ttyhawk (recursos do terminal) e edgegoat (casos-limite do autopilot).

## Licenca

MIT, kwy404.
