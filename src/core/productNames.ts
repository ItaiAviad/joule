/**
 * Names of Israeli products by barcode from the public price comparison chp.co.il. It has no
 * nutrition values, but it knows almost every 729 code, so the user only has to scan the label.
 */
import { tidyName, type RetailProduct } from './retailProduct';

export const productNameUrl = (barcode: string) =>
  `https://chp.co.il/autocompletion/product_extended?term=${encodeURIComponent(barcode)}`;

interface Suggestion {
  parts?: { name_and_contents?: string; manufacturer_and_barcode?: string };
}

export function parseProductName(data: unknown, barcode: string): RetailProduct | null {
  let list = data;
  if (typeof data === 'string') {
    try {
      list = JSON.parse(data) as unknown;
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) return null;
  // The list also has products with a similar name; only the one that shows the code is right
  const parts = (list as Suggestion[])
    .map((s) => s?.parts)
    .find((p) => (p?.manufacturer_and_barcode ?? '').split(/\D+/).includes(barcode));
  const name = tidyName(parts?.name_and_contents);
  if (!name) return null;
  const brand = /מותג:\s*([^,]+),/.exec(parts?.manufacturer_and_barcode ?? '')?.[1]?.trim();
  return { barcode, name, nameHe: name, brand: brand || undefined, per100g: {}, source: 'names' };
}
