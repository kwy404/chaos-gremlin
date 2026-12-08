import type { GremlinTroop } from "../gremlin.js";

/** Minimal shapes so we do not depend on @types/express. */
interface ReqLike {
  path?: string;
  method?: string;
  [key: string]: unknown;
}
interface ResLike {
  statusCode?: number;
  setHeader?: (name: string, value: string) => void;
  status?: (code: number) => ResLike;
  json?: (body: unknown) => unknown;
  end?: (body?: unknown) => unknown;
}
type NextLike = (err?: unknown) => void;

export interface ExpressGremlinOptions {
  /** Tags attached to every request context. Default ["http"]. */
  tags?: string[];
  /** Status code sent when a gremlin decides to fail the request. Default 503. */
  failStatus?: number;
  /** Add an `x-chaos-gremlin` response header on struck requests. Default true. */
  header?: boolean;
}

/**
 * Express / Connect middleware. On each request the troop may strike: a thrown
 * gremlin becomes a failed response, a latency gremlin delays it, and quiet
 * requests pass straight through. Mount it only where you want chaos.
 */
export function expressGremlin(troop: GremlinTroop, opts: ExpressGremlinOptions = {}) {
  const tags = opts.tags ?? ["http"];
  const failStatus = opts.failStatus ?? 503;
  const header = opts.header ?? true;

  return function chaosMiddleware(req: ReqLike, res: ResLike, next: NextLike): void {
    troop
      .attack({ tags, target: req.path, phase: "before", meta: { req, res }, args: [req] })
      .then((outcome) => {
        if (header && outcome.applied && res.setHeader) {
          res.setHeader("x-chaos-gremlin", outcome.gremlin ?? "strike");
        }
        next();
      })
      .catch((err) => {
        if (header && res.setHeader) res.setHeader("x-chaos-gremlin", "strike");
        if (res.status && res.json) {
          res.status(failStatus).json({
            error: "chaos-gremlin injected a failure",
            gremlin: (err as { name?: string })?.name,
            message: err instanceof Error ? err.message : String(err),
          });
          return;
        }
        next(err);
      });
  };
}
