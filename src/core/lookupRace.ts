import { combineProducts, type CombinedProduct } from './combineProducts';
import type { RetailProduct } from './retailProduct';

export interface RaceResult {
  best: CombinedProduct | null;
  /** Sources that gave no answer at all (offline, too slow, blocked) */
  failed: number;
}

/** After a credible answer: time for a better or a confirming source that is almost there */
export const GRACE_MS = 300;
/** After an incomplete or doubtful answer: time for the others to do better */
export const DOUBT_MS = 2000;

/**
 * Asks all sources at the same time and stops as soon as waiting longer makes no sense. Each
 * source has its own time limit, so the slowest one bounds the wait when nobody knows the product.
 * `slow` sources count as much, but a credible answer never waits for them.
 */
export function raceProducts(
  tasks: Promise<RetailProduct | null>[],
  slow: Promise<RetailProduct | null>[] = [],
  { graceMs = GRACE_MS, doubtMs = DOUBT_MS } = {}
): Promise<RaceResult> {
  return new Promise((resolve) => {
    const products: RetailProduct[] = [];
    let best: CombinedProduct | null = null;
    let open = tasks.length + slow.length;
    let openFast = tasks.length;
    let failed = 0;
    let endsAt = Infinity;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(timer);
      resolve({ best, failed });
    };
    const settle = (fast: boolean) => {
      open -= 1;
      if (fast) openFast -= 1;
      if (open <= 0 || best?.full || (best?.credible && openFast <= 0)) return finish();
      if (!best) return;
      const end = Date.now() + (best.credible ? graceMs : doubtMs);
      if (end >= endsAt) return;
      endsAt = end;
      clearTimeout(timer);
      timer = setTimeout(finish, end - Date.now());
    };
    if (open === 0) return finish();
    const follow = (task: Promise<RetailProduct | null>, fast: boolean) =>
      void task.then(
        (product) => {
          if (product) {
            products.push(product);
            best = combineProducts(products);
          }
          settle(fast);
        },
        () => {
          failed += 1;
          settle(fast);
        }
      );
    tasks.forEach((task) => follow(task, true));
    slow.forEach((task) => follow(task, false));
  });
}
