/**
 * Joule barcode fallback proxy — Cloudflare Worker.
 *
 * Browsers cannot call Israeli retail catalogs directly (no CORS headers), so
 * the app asks this Worker when Open Food Facts does not know a barcode:
 *
 *   GET /barcode/7290004127329  ->  { found: true, product: { ... } }
 *
 * The Worker queries each configured source in order, normalizes the first
 * usable answer to Joule's per-100g shape, and caches the result at the edge.
 * It is stateless, key-less and stores no user data. The app then saves the
 * product into its local foods database, so each barcode is fetched once.
 */

const FOUND_TTL_SECONDS = 60 * 60 * 24 * 30; // products rarely change
const MISS_TTL_SECONDS = 60 * 60 * 24; // retry unknown codes daily
const UPSTREAM_TIMEOUT_MS = 5000;

/** Hebrew / English nutrition row labels -> Joule nutrient keys (specific rows first). */
const LABEL_RULES = [
  ['saturatedFat', /רווי|saturat/i],
  ['transFat', /טרנס|טראנס|trans/i],
  ['cholesterol', /כולסטרול|cholesterol/i],
  ['sugar', /סוכר|sugar/i, /כפיות|כפית|teaspoon/i],
  ['carbs', /פחמימ|carbohydrate/i],
  ['fiber', /סיבים|fib(?:er|re)/i],
  ['protein', /חלבונ|חלבון|protein/i],
  ['fat', /שומנ|שומן|fat/i],
  ['sodium', /נתרן|sodium/i],
  ['calcium', /סידן|calcium/i],
  ['potassium', /אשלגן|potassium/i],
  ['iron', /ברזל|iron/i],
  ['calories', /קלוריות|אנרגיה|energy|calories/i],
];

function classifyLabel(label) {
  for (const [key, match, reject] of LABEL_RULES) {
    if (match.test(label) && !(reject && reject.test(label))) return key;
  }
  return null;
}

/** "4.95" -> 4.95, "L 0.5" / "פחות מ-0.5" (less than) -> 0, garbage -> undefined */
function parseValue(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return undefined;
  if (/^(l\b|<|פחות)/i.test(text)) return 0;
  const m = /(\d+(?:[.,]\d+)?)/.exec(text);
  if (!m) return undefined;
  const n = Number(m[1].replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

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
  const res = await fetchWithTimeout('https://www.rami-levy.co.il/api/catalog', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': 'Mozilla/5.0 (compatible; JouleBarcodeProxy/1.0)',
    },
    body: JSON.stringify({ q: barcode, store: '331', aggs: 1 }),
  });
  if (!res.ok) throw new Error(`rami-levy HTTP ${res.status}`);
  const data = await res.json();
  const item = (data?.data ?? []).find((d) => String(d?.barcode) === String(Number(barcode)));
  if (!item) return null;

  const gs = item.gs ?? {};
  const per100g = {};
  let servingRatio;
  for (const row of gs.Nutritional_Values ?? []) {
    const key = classifyLabel(String(row?.label ?? ''));
    if (!key || per100g[key] !== undefined) continue;
    const fields = row.fields ?? [];
    const col100 = fields.find((f) => /100/.test(`${f.col_label ?? ''}${f.field_name ?? ''}`));
    const value = parseValue(col100?.value);
    if (value === undefined) continue;
    per100g[key] = value;
    // Serving weight is not listed directly; derive it from the two energy columns
    if (key === 'calories' && value > 0) {
      const perServing = parseValue(fields.find((f) => f !== col100)?.value);
      if (perServing && perServing > 0) servingRatio = perServing / value;
    }
  }
  if (per100g.calories === undefined && per100g.protein === undefined) return null;

  const servingGrams =
    servingRatio && servingRatio > 0.05 && servingRatio < 10 && Math.abs(servingRatio - 1) > 0.01
      ? Math.round(servingRatio * 100)
      : undefined;
  const nameHe = String(gs.name || item.name || '').trim();
  const nameEn = String(gs.Product_Description_English || '').trim();
  return {
    barcode,
    name: nameEn || nameHe,
    nameHe: nameHe || undefined,
    brand: String(gs.BrandName || '').trim() || undefined,
    per100g,
    servingGrams,
    servingLabel: servingGrams ? `1 serving (${servingGrams}g)` : undefined,
    source: 'rami-levy',
  };
}

/** Sources are tried in order; add new Israeli catalogs here. */
const SOURCES = [lookupRamiLevy];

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
        product = await source(barcode);
        if (product) break;
      } catch {
        upstreamFailed = true;
      }
    }

    if (!product && upstreamFailed) {
      // Do not cache: the product may exist but a source was unreachable
      return json({ found: false, error: 'upstream_unavailable' }, 502, cors);
    }

    const response = product
      ? json({ found: true, product }, 200, cors, FOUND_TTL_SECONDS)
      : json({ found: false }, 200, cors, MISS_TTL_SECONDS);
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  },
};
