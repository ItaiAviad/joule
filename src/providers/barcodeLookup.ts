import { barcodeKey, hasValidCheckDigit, isUpcCode } from '@/core/barcode';
import { repairBarcode } from '@/core/barcodeRepair';
import { combineProducts, type CombinedProduct } from '@/core/combineProducts';
import { GRACE_MS, raceProducts, type RaceResult } from '@/core/lookupRace';
import { productToFood } from '@/core/productFood';
import type { RetailProduct } from '@/core/retailProduct';
import type { FoodItem } from '@/types/nutrition';
import { hasIsraeliCatalog, lookupIsraeliProduct, lookupProductName } from './ilProxyProvider';
import { wait } from './net';
import { lookupOffProduct, lookupOffProducts } from './openFoodFacts';
import { lookupUsdaProduct } from './usdaProvider';

export type BarcodeLookupStatus =
  | 'found'       // usable food, ready to log
  | 'incomplete'  // product known (name/brand) but without nutrition values
  | 'not_found'   // every reachable source answered "unknown"
  | 'offline'     // not found locally and no remote source could be reached
  | 'invalid';    // not a barcode

export interface BarcodeLookupResult {
  status: BarcodeLookupStatus;
  /** The code of the product: not the scanned one when that one had a wrong digit */
  barcode: string;
  food?: FoodItem;
  /** Which layer resolved the code */
  via?: 'local' | 'off' | 'il-proxy' | 'usda';
  /** The code as it was read, when one digit was put right to find the product */
  correctedFrom?: string;
  /** The values do not fit together (energy against macros), or something is missing */
  doubtful?: boolean;
  /** Not every source could be reached, so a later try can still find the product */
  unsure?: boolean;
}

/** Israeli catalogs take one code for each request, so only the most likely repairs go there */
const MAX_REPAIR_REQUESTS = 8;

/** Values that contradict each other so much that typing them from the label is better */
const MIN_SCORE = 0.4;

const found = (code: string, best: CombinedProduct): BarcodeLookupResult => {
  const food = productToFood(best.product, code);
  return {
    status: 'found',
    barcode: code,
    food,
    via: food.source === 'off' || food.source === 'usda' ? food.source : 'il-proxy',
    doubtful: !best.credible || undefined,
  };
};

/** One round for all repairs of a wrong code; the most likely one that exists wins. */
async function findRepaired(codes: string[], signal: AbortSignal): Promise<BarcodeLookupResult | null> {
  if (codes.length === 0) return null;
  const products: RetailProduct[] = [];
  const collect = (answer: Promise<RetailProduct[]>) =>
    answer.then((list) => void products.push(...list)).catch(() => undefined);
  const existing = () =>
    codes.flatMap((code) => {
      const best = combineProducts(products.filter((p) => barcodeKey(p.barcode) === barcodeKey(code)));
      return best?.credible && best.product.name ? [{ code, best }] : [];
    });

  const world = collect(lookupOffProducts(codes, signal));
  const retail = hasIsraeliCatalog() ? codes.slice(0, MAX_REPAIR_REQUESTS) : [];
  await Promise.all(
    retail.map((code) => collect(lookupIsraeliProduct(code, signal).then((p) => (p ? [p] : []))))
  );
  await (existing().length > 0 ? Promise.race([world, wait(GRACE_MS)]) : world);
  const hits = existing();
  const first = hits[0];
  if (!first) return null;
  // Now that the code is known, all sources together give the best values for it
  const { best } = await raceProducts([Promise.resolve(first.best.product), ...askSources(first.code, signal)]);
  const result = found(first.code, best ?? first.best);
  return { ...result, doubtful: result.doubtful || hits.length > 1 || undefined };
}

const askSources = (code: string, signal: AbortSignal) => [
  lookupOffProduct(code, signal),
  ...(hasIsraeliCatalog() ? [lookupIsraeliProduct(code, signal)] : []),
];

/**
 * Asks all sources for a code that is not on the phone. When its check digit is wrong, the likely
 * repairs are asked at the same time, and used only when the code itself is not found.
 */
export async function lookupRemote(code: string, signal?: AbortSignal): Promise<BarcodeLookupResult> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop, { once: true });
  if (signal?.aborted) stop();
  try {
    const wrong = !hasValidCheckDigit(code);
    const repairs = repairBarcode(code);
    const early = wrong ? findRepaired(repairs, controller.signal) : null;

    const tasks = askSources(code, controller.signal);
    // It knows products of North America only, and a free key gives few requests
    const slow = isUpcCode(code) ? [lookupUsdaProduct(code, controller.signal)] : [];
    const asked = raceProducts(tasks, slow);
    // A wrong code rarely exists: once its repair is found, it gets only a moment more
    const nobody: RaceResult = { best: null, failed: 0 };
    const hurry = early?.then((r) => (r ? wait(GRACE_MS).then(() => nobody) : asked)) ?? asked;
    const { best, failed } = await Promise.race([asked, hurry]);
    if (best && best.score >= MIN_SCORE && best.product.name) return found(code, best);

    const [repaired, named] = await Promise.all([
      best ? null : (early ?? findRepaired(repairs, controller.signal)),
      best?.product.name ? null : lookupProductName(code).catch(() => null),
    ]);
    // Values without a name get the name; a name without values still fills in the form
    const all = [...(best ? [best.product] : []), ...(named ? [named] : [])];
    const last = combineProducts(all);
    if (last && last.score >= MIN_SCORE) return found(code, last);
    if (repaired) return { ...repaired, correctedFrom: code };
    if (last) {
      const food = { ...productToFood(last.product, code), incomplete: true };
      return { status: 'incomplete', barcode: code, food, via: food.source === 'off' ? 'off' : 'il-proxy' };
    }
    if (failed === tasks.length + slow.length) return { status: 'offline', barcode: code };
    return { status: 'not_found', barcode: code, unsure: failed > 0 || undefined };
  } finally {
    signal?.removeEventListener('abort', stop);
    stop();
  }
}
