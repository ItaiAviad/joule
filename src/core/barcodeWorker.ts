/** Background thread of the JavaScript barcode decoder, so that the camera preview never stutters. */
import { decodeBarcode } from './barcodeDecode';
import { createFitter } from './barcodeFit';
import { findBars, toGray, type GrayImage } from './barcodeImage';

export interface DecodeRequest {
  frame: number;
  /** The phone's own decoder already found nothing in this picture */
  hard: boolean;
  /** The picture; browsers without `OffscreenCanvas` send the pixels */
  picture: ImageBitmap | ImageData;
}

let canvas: OffscreenCanvas | undefined;

function pixelsOf(picture: ImageBitmap | ImageData): ImageData | null {
  if (!('close' in picture)) return picture;
  const { width, height } = picture;
  if (canvas?.width !== width || canvas.height !== height) canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx?.drawImage(picture, 0, 0);
  picture.close();
  return ctx?.getImageData(0, 0, width, height) ?? null;
}

const fit = createFitter();
/** Now and then the second best place, when the first is not a barcode */
function fitted(image: GrayImage, frame: number): string | null {
  const bars = findBars(image, frame % 3 === 2 ? 1 : 0);
  return bars && fit(image, bars);
}

self.onmessage = ({ data }: MessageEvent<DecodeRequest>) => {
  const pixels = pixelsOf(data.picture);
  if (!pixels) return self.postMessage(null);
  const image = toGray(pixels.data, pixels.width, pixels.height);
  self.postMessage((data.hard ? null : decodeBarcode(image, data.frame)) ?? fitted(image, data.frame));
};
