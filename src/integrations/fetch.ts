import type { GremlinTroop } from "../gremlin.js";

type FetchLike = (input: unknown, init?: unknown) => Promise<unknown>;

export interface FetchGremlinOptions {
  /** Tags for every request context. Default ["fetch", "network"]. */
  tags?: string[];
  /** Only attack requests whose URL contains one of these substrings. */
  only?: string[];
}

/**
 * Wrap a fetch implementation so outbound HTTP calls may be attacked. Pass your
 * own fetch, or omit to wrap the global one. Returns the wrapped fetch and a
 * `restore` for the global case.
 */
export function wrapFetch(
  troop: GremlinTroop,
  baseFetch: FetchLike | undefined,
  opts: FetchGremlinOptions = {},
): { fetch: FetchLike; restore: () => void } {
  const tags = opts.tags ?? ["fetch", "network"];
  const target = baseFetch ?? (globalThis.fetch as unknown as FetchLike);
  const hadGlobal = baseFetch === undefined && typeof globalThis.fetch === "function";

  const wrapped: FetchLike = async (input, init) => {
    const url = typeof input === "string" ? input : (input as { url?: string })?.url ?? "";
    if (opts.only && !opts.only.some((s) => url.includes(s))) {
      return target(input, init);
    }
    const before = await troop.attack({ tags, target: url, phase: "before", args: [input, init] });
    if (before.replaceResult) return before.replaceResult.value;
    return target(input, init);
  };

  const restore = () => {
    if (hadGlobal) (globalThis as { fetch: FetchLike }).fetch = target;
  };
  if (hadGlobal) (globalThis as { fetch: FetchLike }).fetch = wrapped;
  return { fetch: wrapped, restore };
}
