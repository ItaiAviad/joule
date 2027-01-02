import { describe, expect, it } from 'vitest';
import {
  barcodeKey,
  barcodeVariants,
  cleanBarcode,
  expandUpcE,
  hasValidCheckDigit,
  isPlausibleScan,
  isUpcCode,
  sameBarcode,
} from '@/core/barcode';

describe('barcode normalization', () => {
  it('strips whitespace, dashes and non-digits', () => {
    expect(cleanBarcode(' 7290-0041 27329\n')).toBe('7290004127329');
    expect(cleanBarcode(undefined)).toBe('');
  });

  it('validates GS1 check digits', () => {
    expect(hasValidCheckDigit('7290004127329')).toBe(true);
    expect(hasValidCheckDigit('7290004127328')).toBe(false);
    expect(hasValidCheckDigit('036000291452')).toBe(true); // UPC-A
    expect(hasValidCheckDigit('96385074')).toBe(true); // EAN-8
    expect(hasValidCheckDigit('12345')).toBe(false);
  });

  it('tells American codes from others, also an EAN-8', () => {
    for (const code of ['036000291452', '0036000291452', '04252614']) expect(isUpcCode(code)).toBe(true);
    for (const code of ['7290004127329', '4008400402222', '80177173', '']) expect(isUpcCode(code)).toBe(false);
  });

  it('treats UPC-A and its EAN-13 form as the same product', () => {
    expect(barcodeKey('036000291452')).toBe('0036000291452');
    expect(sameBarcode('036000291452', '0036000291452')).toBe(true);
    expect(sameBarcode('7290004127329', ' 7290004127329 ')).toBe(true);
    expect(sameBarcode('7290004127329', '7290004131074')).toBe(false);
    expect(sameBarcode('', '')).toBe(false);
  });

  it('expands zero-suppressed UPC-E to UPC-A', () => {
    expect(expandUpcE('04252614')).toBe('042100005264');
    expect(expandUpcE('96385074')).toBeNull();
  });

  it('lists query variants, scanned form first', () => {
    expect(barcodeVariants('036000291452')).toEqual(['036000291452', '0036000291452']);
    expect(barcodeVariants('0036000291452')).toEqual(['0036000291452', '036000291452']);
    expect(barcodeVariants('7290004127329')).toEqual(['7290004127329']);
    expect(barcodeVariants('04252614')).toEqual(['04252614', '042100005264', '0042100005264']);
    expect(barcodeVariants('abc')).toEqual([]);
  });

  it('rejects camera misreads with a bad checksum', () => {
    expect(isPlausibleScan('7290004127329')).toBe(true);
    expect(isPlausibleScan('7290004127320')).toBe(false);
    expect(isPlausibleScan('123')).toBe(false);
    expect(isPlausibleScan('2000123456')).toBe(true); // in-store code, nothing to verify
  });
});
