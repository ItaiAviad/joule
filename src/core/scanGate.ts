import { cleanBarcode, isPlausibleScan } from './barcode';

/**
 * Decides when a camera read can be trusted. A long code with a valid check digit is accepted at
 * once. Anything else must be read twice in a row: one bad frame can invent digits, and a part of
 * a long code can look like a short one.
 */
export function createScanGate(): (raw: string) => string | null {
  let pending = '';
  return (raw) => {
    const code = cleanBarcode(raw);
    if (!code) return null;
    if ([12, 13, 14].includes(code.length) && isPlausibleScan(code)) return code;
    if (pending === code) return code;
    pending = code;
    return null;
  };
}
