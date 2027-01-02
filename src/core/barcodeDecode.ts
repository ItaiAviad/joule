/** JavaScript barcode decoder on grey pixels, for browsers without their own one. */
// Only the parts for product codes: the whole library is five times larger
import BarcodeFormat from '@zxing/library/esm/core/BarcodeFormat';
import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap';
import DecodeHintType from '@zxing/library/esm/core/DecodeHintType';
import GlobalHistogramBinarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer';
import MultiFormatOneDReader from '@zxing/library/esm/core/oned/MultiFormatOneDReader';
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource';
import { evenRows, findBars, uprightStrip, type GrayImage } from './barcodeImage';

const hints = new Map<DecodeHintType, unknown>([
  [
    DecodeHintType.POSSIBLE_FORMATS,
    [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128],
  ],
]);
const reader = new MultiFormatOneDReader(hints);

function readRows({ data, width, height }: GrayImage): string | null {
  try {
    const source = new RGBLuminanceSource(data, width, height);
    return reader.decode(new BinaryBitmap(new GlobalHistogramBinarizer(source)), hints).getText();
  } catch {
    return null; // No code in this picture
  }
}

/**
 * Text of the barcode in the picture, or null. The bars are found first and turned upright, so
 * the angle of the phone does not matter. `frame` counts the pictures: each one looks at another
 * place or takes more light together, because the same attempt would only fail again.
 */
export function decodeBarcode(image: GrayImage, frame = 0): string | null {
  for (const skip of [0, 1 + (frame % 2)]) {
    const bars = findBars(image, skip);
    if (!bars) break;
    const strip = uprightStrip(image, bars, { average: frame % 2 ? 12 : 4 });
    const text = readRows(evenRows(strip, 140)) ?? readRows(evenRows(strip, 80, 10));
    if (text) return text;
  }
  return null;
}
