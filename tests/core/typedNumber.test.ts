import { expect, it } from 'vitest';
import { typedNumber } from '@/components/ui/NumberInput';
import { cellNumber, fitNumber } from '@/core/nutrition';

it.each([
  ['12,5', '12', '12.5'],
  ['1.2.3', '1.2', '1.23'],
  ['1.239', '1.23', '1.23'],
  ['007', '00', '7'],
  ['.5', '.', '.5'],
  ['12e-3', '12', '123'],
  ['', '5', ''],
  // One digit too many is not taken
  ['99999', '9999', '9999'],
  // An old number above the limit can still be made smaller
  ['12345', '123456', '12345'],
])('typing "%s" after "%s" gives "%s"', (raw, before, after) => {
  expect(typedNumber(raw, before, 9999)).toBe(after);
});

it('numbers stay short in narrow places', () => {
  expect([0.4, 999.4, 999.6, 9990, 1_234_567].map(cellNumber)).toEqual(['0', '999', '1K', '10K', '1.2M']);
  expect([99_999, 1_234_567].map(fitNumber)).toEqual(['99,999', '1.2M']);
});
