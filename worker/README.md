# Joule barcode fallback proxy

**Web app only.** The Android app calls the catalog directly and does not need this Worker.

A ~150-line Cloudflare Worker that resolves Israeli barcodes Open Food Facts
does not know. Israeli retail catalogs do not send CORS headers, so the app
cannot call them from the browser; this Worker does it server-side and returns
one small normalized JSON document.

```
GET https://joule-api.itaiav.com/barcode/7290004127329

{ "found": true,
  "product": { "barcode": "7290004127329", "name": "קוטג' 5%", "brand": "תנובה",
               "per100g": { "calories": 98, "protein": 11, "fat": 5, "carbs": 1.5, ... },
               "source": "rami-levy" } }
```

## How the app uses it

`lookupBarcodeUnified` (`src/providers/registry.ts`) resolves a scan:

1. Foods on the phone — offline, 0 requests.
2. Open Food Facts, **this proxy** (only when `VITE_BARCODE_PROXY_URL` is set) and USDA
   (codes that are not Israeli) at the same time. The answers are checked and put together.

Any remote hit is written to the local foods database, so each barcode costs at
most one proxy request per device, ever. Results are also cached at the
Cloudflare edge (30 days for hits, 1 day for misses).

## Deploy

```bash
cd worker
npx wrangler login
npx wrangler deploy
```

`wrangler.toml` routes the Worker to `joule-api.itaiav.com` (a custom domain on
your Cloudflare zone). Change or remove the `routes` entry to use another
hostname or the default `*.workers.dev` URL.

Then point the app at it in `.env`:

```bash
VITE_BARCODE_PROXY_URL=https://joule-api.itaiav.com
```

Optionally lock the proxy to your app's origins via `ALLOWED_ORIGINS` in
`wrangler.toml`.

## Adding a source

Write a `lookupXyz(barcode)` function in `src/index.js` returning the product
shape above (or `null`), and append it to `SOURCES`. Sources are tried in order
and the first answer with nutrition values wins; a name alone is the last resort.

## Notes

- No secrets, no accounts, no user data: the only input is a barcode.
- The Worker relies on a public retail catalog endpoint that may change without
  notice. When a source breaks the app simply falls through to the next step
  (and ultimately to the on-device label scan), so scans never get stuck.
