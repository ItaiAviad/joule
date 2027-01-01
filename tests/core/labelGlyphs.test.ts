import { describe, expect, it } from 'vitest';
import { repairWords, type Glyph } from '@/core/labelGlyphs';

/** White picture with black boxes [x0, y0, x1, y1] */
function picture(boxes: number[][]) {
  const [width, height] = [200, 60];
  const data = new Uint8ClampedArray(width * height).fill(255);
  for (const [x0, y0, x1, y1] of boxes) for (let y = y0!; y < y1!; y++) data.fill(0, y * width + x0!, y * width + x1!);
  return { data, width, height };
}
const glyph = (text: string, x0: number, y0: number, x1: number, y1: number): Glyph => ({ text, x0, y0, x1, y1 });

describe('glyph repair', () => {
  const seven = [20, 10, 34, 40];
  const five = [46, 10, 60, 40];
  // The recognizer gives the box of the 5 from the end of the 7, over the point
  const word = [glyph('7', 20, 10, 34, 40), glyph('5', 35, 10, 60, 40)];

  it('puts back a decimal point that is in the picture', () => {
    expect(repairWords([word], picture([seven, five, [38, 36, 42, 40]]))).toEqual(['7.5']);
    expect(repairWords([word], picture([seven, five, [38, 36, 42, 46]]))).toEqual(['7,5']);
  });
  it('adds no point where the picture has none, or a mark higher up', () => {
    expect(repairWords([word], picture([seven, five]))).toEqual(['75']);
    expect(repairWords([word], picture([seven, five, [38, 20, 42, 24]]))).toEqual(['75']);
  });
  it('joins two words with a point between them', () => {
    const image = picture([seven, five, [38, 36, 42, 40]]);
    expect(repairWords([[word[0]!], [glyph('5', 46, 10, 60, 40)]], image)).toEqual(['7.5', '']);
  });
  it('reads a low last digit as g and keeps a real 9', () => {
    const low = [glyph('8', 20, 10, 34, 40), glyph('9', 38, 18, 52, 49)];
    expect(repairWords([low], picture([seven, [38, 18, 52, 49]]))).toEqual(['8g']);
    const nine = [glyph('8', 20, 10, 34, 40), glyph('9', 38, 10, 52, 40)];
    expect(repairWords([nine], picture([seven, [38, 10, 52, 40]]))).toEqual(['89']);
  });
});
