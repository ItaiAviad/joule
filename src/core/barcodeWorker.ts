/** Background thread of the JavaScript barcode decoder, so that the camera preview never stutters. */
import { decodeBarcode } from './barcodeDecode';
import { toGray } from './barcodeImage';

export interface DecodeRequest {
  frame: number;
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

self.onmessage = ({ data }: MessageEvent<DecodeRequest>) => {
  const pixels = pixelsOf(data.picture);
  self.postMessage(pixels && decodeBarcode(toGray(pixels.data, pixels.width, pixels.height), data.frame));
};
