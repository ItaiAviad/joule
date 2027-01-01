/**
 * Finds the codes that a wrongly read or typed barcode most likely stands for. The check digit
 * shows that one digit is wrong but not which one, so every possible repair is ranked by how
 * likely that mistake is. Only a repair whose product exists may be used (see the lookup).
 */
import { cleanBarcode, expandUpcE, hasValidCheckDigit } from './barcode';

/** Digits that look alike in print or sit together on the keypad */
const LOOKALIKES = new Set(['17', '08', '38', '56', '68', '69', '89', '49', '14', '27', '35', '09', '06']);
const ISRAEL = '729';

const lookAlike = (a: string, b: string) => LOOKALIKES.has(a < b ? a + b : b + a);

/** Prefixes that no packaged food has: not given out, used inside one shop, or books and coupons */
const isUnlikely = (code: string) => code.length === 13 && /^(1[4-9]|2|97[7-9]|98|99)/.test(code);

/**
 * Most likely codes first. A code with a correct check digit gives almost nothing: only two swapped
 * digits can hide from the check digit, and that is offered just for the Israeli prefix.
 */
export function repairBarcode(raw: string, limit = 24): string[] {
  const code = cleanBarcode(raw);
  if (code.length < 7 || code.length > 14) return [];
  const costs = new Map<string, number>();
  const add = (candidate: string, cost: number) => {
    if (candidate === code || !hasValidCheckDigit(candidate)) return;
    let total = cost;
    if (candidate.startsWith(ISRAEL)) total -= 2;
    else if (code.startsWith(ISRAEL)) total += 2;
    if (isUnlikely(candidate)) total += 3;
    costs.set(candidate, Math.min(total, costs.get(candidate) ?? Infinity));
  };

  const swapped = (i: number) => code.slice(0, i) + code[i + 1] + code[i] + code.slice(i + 2);
  if (hasValidCheckDigit(code) || expandUpcE(code)) {
    for (let i = 0; i < 2; i++) {
      if (swapped(i).startsWith(ISRAEL)) add(swapped(i), 2);
    }
    return [...costs.keys()];
  }

  // One wrong digit
  if ([8, 12, 13, 14].includes(code.length)) {
    for (let i = 0; i < code.length; i++) {
      for (let d = 0; d <= 9; d++) {
        const digit = String(d);
        if (digit === code[i]) continue;
        add(code.slice(0, i) + digit + code.slice(i + 1), lookAlike(digit, code[i]!) ? 1.5 : 3);
      }
      if (i + 1 < code.length) add(swapped(i), 2.5);
    }
  }
  // One digit missing: the first one most often, as it is printed outside of the bars
  if ([7, 11, 12, 13].includes(code.length)) {
    for (let i = 0; i <= code.length; i++) {
      for (let d = 0; d <= 9; d++) {
        add(code.slice(0, i) + String(d) + code.slice(i), i === 0 ? 1.5 : i === code.length ? 2.5 : 3.5);
      }
    }
  }
  // One digit too many
  if ([9, 13, 14].includes(code.length)) {
    for (let i = 0; i < code.length; i++) {
      const first = i === 0 || i === code.length - 1;
      add(code.slice(0, i) + code.slice(i + 1), first ? 1.5 : code[i] === code[i - 1] ? 2 : 3.5);
    }
  }

  return [...costs]
    .filter(([candidate]) => [8, 12, 13].includes(candidate.length))
    .sort((a, b) => a[1] - b[1])
    .slice(0, limit)
    .map(([candidate]) => candidate);
}
