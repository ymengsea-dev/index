import type { CropRect, ImageLine, Rotation } from './imageLine.ts';

/** Widths in pixels for the Size items of the image menu. */
export const SIZE_PRESETS = { small: 240, medium: 480, large: 720 } as const;

/** Crop shapes offered in the crop box, as width over height. Null is free. */
export const CROP_SHAPES: readonly { readonly label: string; readonly ratio: number | null }[] = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '16:9', ratio: 16 / 9 },
];

/** The crop box never gets smaller than this, in percent of the image. */
const MIN_CROP = 5;
const FULL: CropRect = { x: 0, y: 0, width: 100, height: 100 };

export type Turn = 'left' | 'right';
export type Corner = 'nw' | 'ne' | 'sw' | 'se';

/** The image turned a quarter. A crop turns with it, so the same part stays shown. */
export function rotateImage(image: ImageLine, turn: Turn): ImageLine {
  const step = turn === 'right' ? 90 : 270;
  const rotation = ((image.rotation + step) % 360) as Rotation;
  const crop = image.crop === null ? null : rotateCrop(image.crop, turn);
  return { ...image, rotation, crop };
}

/** A crop of the shown image, moved to where that part sits after a quarter turn. */
export function rotateCrop(crop: CropRect, turn: Turn): CropRect {
  if (turn === 'right') return { x: 100 - crop.y - crop.height, y: crop.x, width: crop.height, height: crop.width };
  return { x: crop.y, y: 100 - crop.x - crop.width, width: crop.height, height: crop.width };
}

/** Width over height of the image as shown, after its rotation. */
export function shownAspect(naturalWidth: number, naturalHeight: number, rotation: Rotation): number {
  const sideways = rotation === 90 || rotation === 270;
  return sideways ? naturalHeight / naturalWidth : naturalWidth / naturalHeight;
}

/** The largest centered crop with `ratio` (width over height) in an image of `aspect`. */
export function cropForShape(ratio: number | null, aspect: number): CropRect {
  if (ratio === null) return FULL;
  // In percent, a crop of ratio r has height = width × aspect / r.
  const heightForFullWidth = (100 * aspect) / ratio;
  const width = heightForFullWidth <= 100 ? 100 : (100 * ratio) / aspect;
  const height = (width * aspect) / ratio;
  return { x: (100 - width) / 2, y: (100 - height) / 2, width, height };
}

/** The crop box dragged by `dx`, `dy` percent, kept inside the image. */
export function moveCrop(start: CropRect, dx: number, dy: number): CropRect {
  const x = clamp(start.x + dx, 0, 100 - start.width);
  const y = clamp(start.y + dy, 0, 100 - start.height);
  return { ...start, x, y };
}

/**
 * The crop box with one corner dragged by `dx`, `dy` percent. With a `ratio` the height
 * follows the width. The opposite corner stays put, and the box stays inside the image.
 */
export function resizeCrop(start: CropRect, corner: Corner, dx: number, dy: number, ratio: number | null, aspect: number): CropRect {
  const west = corner === 'nw' || corner === 'sw';
  const north = corner === 'nw' || corner === 'ne';
  const right = start.x + start.width;
  const bottom = start.y + start.height;

  const roomX = west ? right : 100 - start.x;
  const roomY = north ? bottom : 100 - start.y;
  let width = clamp(start.width + (west ? -dx : dx), MIN_CROP, roomX);
  let height = clamp(start.height + (north ? -dy : dy), MIN_CROP, roomY);
  if (ratio !== null) {
    height = (width * aspect) / ratio;
    if (height > roomY) {
      height = roomY;
      width = (height * ratio) / aspect;
    }
  }
  const x = west ? right - width : start.x;
  const y = north ? bottom - height : start.y;
  return { x, y, width, height };
}

/** Null for a crop that shows the whole image, so the note stays clean. */
export function cleanCrop(crop: CropRect): CropRect | null {
  const whole = crop.x <= 0.05 && crop.y <= 0.05 && crop.width >= 99.95 && crop.height >= 99.95;
  return whole ? null : crop;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}
