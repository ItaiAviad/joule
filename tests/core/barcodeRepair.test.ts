import { describe, expect, it } from 'vitest';
import { hasValidCheckDigit } from '@/core/barcode';
import { repairBarcode } from '@/core/barcodeRepair';

const CODE = '7290004127329';

describe('barcode repair', () => {
  it('puts a 1 that is really a 7 first', () => {
    expect(repairBarcode('1290004127329')[0]).toBe(CODE);
  });

  it('finds a missing first digit and an extra one', () => {
    expect(repairBarcode(CODE.slice(1))[0]).toBe(CODE);
    expect(repairBarcode(`1${CODE}`)).toContain(CODE);
    expect(repairBarcode('5449000000997')).toContain('5449000000996');
  });

  it('finds any single wrong digit, a look-alike before the others', () => {
    for (let i = 0; i < CODE.length; i++) {
      const wrong = CODE.slice(0, i) + ((Number(CODE[i]) + 3) % 10) + CODE.slice(i + 1);
      expect(repairBarcode(wrong)).toContain(CODE);
    }
    // 8 read as 3
    expect(repairBarcode('7290000066313').indexOf('7290000066318')).toBeLessThan(5);
  });

  it('gives only codes with a correct check digit, each once, and never the code itself', () => {
    const list = repairBarcode('7290004127328');
    expect(list.every(hasValidCheckDigit)).toBe(true);
    expect(new Set(list).size).toBe(list.length);
    expect(list).not.toContain('7290004127328');
    expect(list.length).toBeLessThanOrEqual(24);
    expect(repairBarcode('7290004127328', 3)).toHaveLength(3);
  });

  it('leaves a correct code alone, except for swapped digits that the check digit cannot see', () => {
    expect(repairBarcode(CODE)).toEqual([]);
    expect(repairBarcode('5449000000996')).toEqual([]);
    expect(repairBarcode('04252614')).toEqual([]);
    expect(hasValidCheckDigit('2790004127329')).toBe(true);
    expect(repairBarcode('2790004127329')).toEqual([CODE]);
  });

  it('ignores codes that are not product codes', () => {
    for (const bad of ['', '123', '123456789012345', 'abc']) expect(repairBarcode(bad)).toEqual([]);
  });
});
