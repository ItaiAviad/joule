import { APP_CONFIG } from '@/config/app';
import { barcodeKey, expandUpcE } from '@/core/barcode';
import type { RetailProduct } from '@/core/retailProduct';
import type { FoodItem } from '@/types/nutrition';
import { fetchJson, wait } from './net';
import { HEBREW_RE, mapOffProduct, OFF_FIELDS, offToProduct, type OffProduct } from './offMapping';
import type { FoodProvider } from './types';

export { mapOffProduct } from './offMapping';

const SEARCH_URL = 'https://search.openfoodfacts.org/search';

/** The form in which Open Food Facts stores a code */
const storedCode = (code: string) => (code.length === 8 ? code : barcodeKey(code));

/** Several codes in one request to the search index, which has its own, higher request limit. */
export async function lookupOffProducts(codes: string[], signal?: AbortSignal): Promise<RetailProduct[]> {
  if (codes.length === 0) return [];
  const q = encodeURIComponent(`code:(${codes.map(storedCode).join(' OR ')})`);
  const data = await fetchJson<{ hits?: OffProduct[] }>(
    `${SEARCH_URL}?q=${q}&page_size=${codes.length}&fields=${OFF_FIELDS}`,
    { signal, timeoutMs: APP_CONFIG.api.lookupTimeoutMs }
  );
  return (data?.hits ?? []).map(offToProduct).filter((p): p is RetailProduct => p !== null);
}

/** The product request is normally answered in 300 ms; after this time the search index is asked too */
const BACKUP_AFTER_MS = 1200;

/**
 * One request per code: the server finds every written form by itself, and it blocks a phone for
 * a minute after about ten requests. When it blocks or is slow, the search index answers instead.
 */
export async function lookupOffProduct(code: string, signal?: AbortSignal): Promise<RetailProduct | null> {
  const upcA = expandUpcE(code);
  if (upcA) return (await lookupOffProducts([code, upcA], signal))[0] ?? null;
  const request = fetchJson<{ status?: number; product?: OffProduct }>(
    `${APP_CONFIG.api.offUrl}/api/v2/product/${storedCode(code)}.json?fields=${OFF_FIELDS}`,
    { signal, timeoutMs: APP_CONFIG.api.lookupTimeoutMs }
  ).then((data) => (data?.status === 1 && data.product ? offToProduct(data.product) : null));
  const answered = request.then(() => true, () => false);
  const backup = Promise.race([answered, wait(BACKUP_AFTER_MS)]).then(async (done) =>
    done || signal?.aborted ? request : ((await lookupOffProducts([code], signal))[0] ?? null)
  );
  return Promise.any([request, backup]);
}

export const openFoodFactsProvider: FoodProvider = {
  id: 'off',
  label: 'Open Food Facts (IL + Global)',

  async search(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    const hasHebrew = HEBREW_RE.test(q);
    const timeoutMs = APP_CONFIG.api.searchTimeoutMs;
    const usable = (raw: OffProduct[]) =>
      raw
        .map(mapOffProduct)
        // Nameless or nutrition-less community stubs are noise in search results
        .filter((x): x is FoodItem => x !== null && !x.incomplete);

    // 1) Fast Search-a-licious API (global + brands, ~150-300ms, CORS-friendly)
    try {
      const data = await fetchJson<{ hits?: OffProduct[]; products?: OffProduct[] }>(
        `${SEARCH_URL}?q=${encodeURIComponent(
          q
        )}&page_size=20&fields=${OFF_FIELDS}&langs=${hasHebrew ? 'he,en' : 'en,he'}`,
        { signal, timeoutMs }
      );
      const mapped = usable(data?.hits ?? data?.products ?? []);
      if (mapped.length > 0) return mapped;
    } catch {
      if (signal?.aborted) return [];
    }

    // 2) Classic Open Food Facts search fallback (world for Latin, IL for Hebrew queries)
    const base = hasHebrew ? APP_CONFIG.api.offIlUrl : APP_CONFIG.api.offUrl;
    try {
      const data = await fetchJson<{ products?: OffProduct[] }>(
        `${base}/cgi/search.pl?search_terms=${encodeURIComponent(
          q
        )}&search_simple=1&action=process&json=1&page_size=12&fields=${OFF_FIELDS}`,
        { signal, timeoutMs }
      );
      return usable(data?.products ?? []);
    } catch {
      return [];
    }
  },
};
