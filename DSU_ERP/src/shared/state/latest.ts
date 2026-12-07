/**
 * Tracks the newest of several overlapping async requests, so a slow or
 * out-of-order response can be recognised and dropped instead of overwriting
 * the result of a request that started later.
 *
 *   const token = guard.next();
 *   const data = await load();
 *   if (!guard.isCurrent(token)) return; // a newer request (or a reset) won
 */
export type LatestGuard = {
  /** Start a request; returns its token. */
  next(): number;
  /** True while no request has started (and no invalidate) since `token`. */
  isCurrent(token: number): boolean;
  /** Make every request in flight stale without starting a new one. */
  invalidate(): void;
};

export function latestGuard(): LatestGuard {
  let current = 0;
  return {
    next: () => ++current,
    isCurrent: (token) => token === current,
    invalidate: () => {
      current++;
    },
  };
}

/**
 * Applies overlapping responses in request order: a response is accepted only
 * if no later request's response has been applied already. Unlike
 * latestGuard, an earlier request that answers first is still applied, which
 * suits counters that the server only ever increases.
 */
export type InOrder = { issue(): number; accept(token: number): boolean };

export function inOrder(): InOrder {
  let issued = 0;
  let applied = 0;
  return {
    issue: () => ++issued,
    accept: (token) => {
      if (token <= applied) return false;
      applied = token;
      return true;
    },
  };
}
