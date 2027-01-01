import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { APP_CONFIG } from '@/config/app';
import { parseProductName, productNameUrl } from '@/core/productNames';
import { parseRamiLevy, RAMI_LEVY_HEADERS, RAMI_LEVY_URL, ramiLevyQuery } from '@/core/ramiLevy';
import type { RetailProduct } from '@/core/retailProduct';
import { fetchJson, ProviderUnreachableError } from './net';

/**
 * Israeli catalogs. They send no CORS headers: the installed app calls them with native HTTP,
 * the web app needs the optional proxy in `worker/` (`VITE_BARCODE_PROXY_URL`).
 */
const native = () => Capacitor.isNativePlatform();

export const hasIsraeliCatalog = () => native() || APP_CONFIG.api.barcodeProxyUrl.length > 0;

async function requestNative(url: string, body?: unknown): Promise<unknown> {
  const timeout = APP_CONFIG.api.lookupTimeoutMs;
  try {
    const res = await CapacitorHttp.request({
      url,
      method: body ? 'POST' : 'GET',
      headers: body ? RAMI_LEVY_HEADERS : { accept: 'application/json' },
      data: body,
      connectTimeout: timeout,
      readTimeout: timeout,
    });
    if (res.status !== 200) throw new ProviderUnreachableError(`HTTP ${res.status}`);
    return res.data;
  } catch (err) {
    if (err instanceof ProviderUnreachableError) throw err;
    throw new ProviderUnreachableError(err instanceof Error ? err.message : 'Network error');
  }
}

/** Label data of an Israeli product; the proxy answers the same from its own cache. */
export async function lookupIsraeliProduct(code: string, signal?: AbortSignal): Promise<RetailProduct | null> {
  if (native()) return parseRamiLevy(await requestNative(RAMI_LEVY_URL, ramiLevyQuery(code)), code);
  const data = await fetchJson<{ found?: boolean; product?: RetailProduct }>(
    `${APP_CONFIG.api.barcodeProxyUrl}/barcode/${encodeURIComponent(code)}`,
    { signal, timeoutMs: APP_CONFIG.api.lookupTimeoutMs }
  );
  return data?.found && data.product ? data.product : null;
}

/** Only the name of a product; the proxy already adds it to its answer. */
export async function lookupProductName(code: string): Promise<RetailProduct | null> {
  return native() ? parseProductName(await requestNative(productNameUrl(code)), code) : null;
}
