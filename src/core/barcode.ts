/**
 * Pure GTIN / barcode helpers.
 *
 * Scanners and databases disagree on how the same product code is written
 * (UPC-A 12 digits vs EAN-13 with a leading 0, zero-suppressed UPC-E, stray
 * whitespace or dashes). Everything that compares or queries barcodes goes
 * through these helpers so one product never becomes a false miss.
 */

/** Keep digits only (drops whitespace, dashes and symbology prefixes). */
export function cleanBarcode(raw: string | undefined | null): string {
  return (raw ?? '').replace(/\D+/g, '');
}

/** GS1 mod-10 check digit validation for GTIN-8 / 12 / 13 / 14. */
export function hasValidCheckDigit(code: string): boolean {
  if (!/^\d+$/.test(code)) return false;
  if (![8, 12, 13, 14].includes(code.length)) return false;
  let sum = 0;
  // Walk right-to-left, skipping the check digit; weights alternate 3,1,3...
  for (let i = code.length - 2, weight = 3; i >= 0; i--, weight = weight === 3 ? 1 : 3) {
    sum += Number(code[i]) * weight;
  }
  return (10 - (sum % 10)) % 10 === Number(code[code.length - 1]);
}

/** Expand a zero-suppressed 8-digit UPC-E code to 12-digit UPC-A (null if not UPC-E). */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const ns = code[0]!;
  const d = code.slice(1, 7);
  const check = code[7]!;
  const last = d[5]!;
  let body: string;
  if (last === '0' || last === '1' || last === '2') {
    body = `${d.slice(0, 2)}${last}0000${d.slice(2, 5)}`;
  } else if (last === '3') {
    body = `${d.slice(0, 3)}00000${d.slice(3, 5)}`;
  } else if (last === '4') {
    body = `${d.slice(0, 4)}00000${d[4]}`;
  } else {
    body = `${d.slice(0, 5)}0000${last}`;
  }
  const upcA = `${ns}${body}${check}`;
  return hasValidCheckDigit(upcA) ? upcA : null;
}

/**
 * Canonical comparison key: the code as a zero-padded GTIN-13.
 * `012345678905` (UPC-A) and `0012345678905` (EAN-13) share one key.
 * Returns '' for input without digits.
 */
export function barcodeKey(raw: string | undefined | null): string {
  const digits = cleanBarcode(raw);
  if (!digits) return '';
  const stripped = digits.replace(/^0+/, '');
  if (!stripped) return '';
  return stripped.length >= 13 ? stripped : stripped.padStart(13, '0');
}

/** A code of the US or Canada (UPC): a GTIN-13 that starts with 0, and not a padded EAN-8 */
export function isUpcCode(raw: string | undefined | null): boolean {
  const code = cleanBarcode(raw);
  return /^0(?!0000)/.test(barcodeKey(expandUpcE(code) ?? code));
}

/** True when two raw codes identify the same product. */
export function sameBarcode(a: string | undefined | null, b: string | undefined | null): boolean {
  const ka = barcodeKey(a);
  return ka !== '' && ka === barcodeKey(b);
}

/**
 * Codes worth sending to a remote database, most likely first.
 * Covers the scanned form, the GTIN-13 form, the UPC-A form and UPC-E expansion.
 */
export function barcodeVariants(raw: string): string[] {
  const digits = cleanBarcode(raw);
  if (!digits) return [];
  const out: string[] = [];
  const add = (c: string | null | undefined) => {
    if (c && !out.includes(c)) out.push(c);
  };
  add(digits);
  if (digits.length === 8) {
    const upcA = expandUpcE(digits);
    add(upcA);
    if (upcA) add(`0${upcA}`);
  } else {
    const key = barcodeKey(digits);
    add(key);
    if (key.startsWith('0')) add(key.slice(1));
  }
  return out;
}

/**
 * Whether a camera read is trustworthy enough to act on immediately.
 * Retail codes carry a check digit, so a failed checksum is a misread.
 * Other lengths (Code 128 in-store labels) have nothing to verify.
 */
export function isPlausibleScan(raw: string): boolean {
  const digits = cleanBarcode(raw);
  if (digits.length < 6) return false;
  if ([8, 12, 13, 14].includes(digits.length)) {
    return hasValidCheckDigit(digits) || (digits.length === 8 && expandUpcE(digits) !== null);
  }
  return true;
}
