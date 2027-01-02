import { cleanBarcode, isPlausibleScan } from './barcode';

/**
 * Decides when a camera read can be trusted. A long code with a valid check digit is accepted at
 * once when it is `clear`. Anything else must be read twice: a part of a long code can look like a
 * short one, and a bad picture can invent digits, even with a valid check digit.
 */
export function createScanGate(): (raw: string, clear?: boolean) => string | null {
  const seen = new Set<string>();
  let last = '';
  return (raw, clear = true) => {
    const code = cleanBarcode(raw);
    if (!code) return null;
    const long = [12, 13, 14].includes(code.length) && isPlausibleScan(code);
    if (long ? clear || seen.has(code) : last === code) return code;
    seen.add(code);
    last = code;
    return null;
  };
}
