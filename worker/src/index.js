/**
 * Joule barcode fallback proxy — Cloudflare Worker.
 *
 * Browsers cannot call Israeli retail catalogs directly (no CORS headers), so
 * the app asks this Worker at the same time as Open Food Facts:
 *
 *   GET /barcode/7290004127329  ->  { found: true, product: { ... } }
 *
 * The Worker takes the label data of the catalog, or only the name when the
 * catalog does not know the product, and caches the result at the edge.
 * It is stateless, key-less and stores no user data. The app then saves the
 * product into its local foods database, so each barcode is fetched once.
 */

import {
  parseRamiLevy,
  RAMI_LEVY_HEADERS,
  RAMI_LEVY_URL,
  ramiLevyQuery,
} from '../../src/core/ramiLevy.ts';
import { parseProductName, productNameUrl } from '../../src/core/productNames.ts';

const FOUND_TTL_SECONDS = 60 * 60 * 24 * 30; // products rarely change
const MISS_TTL_SECONDS = 60 * 60 * 24; // retry unknown codes daily
const UPSTREAM_TIMEOUT_MS = 5000;
const USER_AGENT = 'Mozilla/5.0 (compatible; JouleBarcodeProxy/1.0)';

async function fetchWithTimeout(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Rami Levy online catalog: structured GS1 nutrition table per barcode. */
async function lookupRamiLevy(barcode) {
  const res = await fetchWithTimeout(RAMI_LEVY_URL, {
    method: 'POST',
    headers: {
      ...RAMI_LEVY_HEADERS,
      'user-agent': USER_AGENT,
    },
    body: JSON.stringify(ramiLevyQuery(barcode)),
  });
  if (!res.ok) throw new Error(`rami-levy HTTP ${res.status}`);
  return parseRamiLevy(await res.json(), barcode);
}

/** Name and brand of almost every Israeli code, without nutrition values. */
async function lookupName(barcode) {
  const res = await fetchWithTimeout(productNameUrl(barcode), { headers: { 'user-agent': USER_AGENT } });
  if (!res.ok) throw new Error(`names HTTP ${res.status}`);
  return parseProductName(await res.text(), barcode);
}

/** Sources are tried in order until one has nutrition values; add new Israeli catalogs here. */
const SOURCES = [lookupRamiLevy, lookupName];
const hasValues = (product) => Object.keys(product.per100g).length > 0;

function corsHeaders(request, env) {
  const allowed = String(env.ALLOWED_ORIGINS || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const origin = request.headers.get('origin') || '';
  const allowOrigin = allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : allowed[0];
  return {
    'access-control-allow-origin': allowOrigin || '*',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

function json(body, status, headers, ttl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': ttl ? `public, max-age=${ttl}` : 'no-store',
      ...headers,
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, cors);

    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/health') {
      return json({ ok: true, service: 'joule-barcode-proxy' }, 200, cors);
    }

    const match = /^\/barcode\/(\d{8,14})$/.exec(url.pathname);
    if (!match) return json({ error: 'not_found' }, 404, cors);
    const barcode = match[1];

    // Edge cache keyed by barcode only (origin-independent)
    const cacheKey = new Request(`${url.origin}/barcode/${barcode}`);
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      const hit = new Response(cached.body, cached);
      for (const [k, v] of Object.entries(cors)) hit.headers.set(k, v);
      return hit;
    }

    let product = null;
    let upstreamFailed = false;
    for (const source of SOURCES) {
      try {
        const answer = await source(barcode);
        if (answer && (!product || hasValues(answer))) product = answer;
        if (product && hasValues(product)) break;
      } catch {
        upstreamFailed = true;
      }
    }

    if (!product && upstreamFailed) {
      return json({ found: false, error: 'upstream_unavailable' }, 502, cors);
    }

    // A name without values is kept for a day only, in case the catalog gets the product
    const ttl = product && hasValues(product) ? FOUND_TTL_SECONDS : MISS_TTL_SECONDS;
    // While a source is down the answer is not cached: that source can know more
    const response = json(product ? { found: true, product } : { found: false }, 200, cors, upstreamFailed ? 0 : ttl);
    if (upstreamFailed) return response;
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  },
};
