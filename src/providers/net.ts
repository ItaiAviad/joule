/** Thrown when a provider could not be reached (offline, timeout, 5xx) as opposed to "not found". */
export class ProviderUnreachableError extends Error {
  constructor(message = 'Provider unreachable') {
    super(message);
    this.name = 'ProviderUnreachableError';
  }
}

/**
 * fetch + JSON with a hard time budget, so one slow provider can never stall a
 * barcode scan or keep a search spinner alive. Combines the caller's abort
 * signal with the timeout. Returns `null` for 404 (definitive "not found").
 */
export async function fetchJson<T>(
  url: string,
  opts: { signal?: AbortSignal; timeoutMs: number; init?: RequestInit }
): Promise<T | null> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (opts.signal?.aborted) controller.abort();
  opts.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  try {
    const res = await fetch(url, { ...opts.init, signal: controller.signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new ProviderUnreachableError(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ProviderUnreachableError) throw err;
    throw new ProviderUnreachableError(err instanceof Error ? err.message : 'Network error');
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
