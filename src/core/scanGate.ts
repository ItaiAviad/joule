import { cleanBarcode, isPlausibleScan } from './barcode';

/**
 * Decides when a camera read can be trusted. A code with a valid check digit is accepted at
 * once; any other code must be read twice in a row, because one bad frame can invent digits.
 */
export function createScanGate(): (raw: string) => string | null {
  let pending = '';
  return (raw) => {
    const code = cleanBarcode(raw);
    if (!code) return null;
    if (isPlausibleScan(code) && [8, 12, 13, 14].includes(code.length)) return code;
    if (pending === code) return code;
    pending = code;
    return null;
  };
}
