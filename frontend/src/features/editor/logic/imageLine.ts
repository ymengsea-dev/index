/**
 * A line that holds only an image, `![cat](assets/cat.png)`, shown as a picture block.
 * Edits never touch the image file. They live in the alt text, `|`-separated as Obsidian
 * does with widths: `![cat|320|crop=10,0,80,100|rot=90](assets/cat.png "A caption")`.
 */
export interface ImageLine {
  readonly alt: string;
  /** Width in pixels, or null to show the image at its own size, up to the page width. */
  readonly width: number | null;
  /** The part shown, in percent of the rotated image, or null for all of it. */
  readonly crop: CropRect | null;
  readonly rotation: Rotation;
  /** Shown under the image. Stored as the Markdown title, so other apps keep it. */
  readonly caption: string | null;
  /** `|` parts this app doesn't know, kept as they were. */
  readonly extra: readonly string[];
  readonly link: string;
}

export interface CropRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type Rotation = 0 | 90 | 180 | 270;

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^()\s]+)(?:\s+"([^"]*)")?\)$/;
const WIDTH_PART = /^\d{1,5}$/;
const CROP_PART = /^crop=([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/;
const ROTATION_PART = /^rot=(90|180|270)$/;

/** Smallest width a drag can make, so the image never vanishes. */
export const MIN_IMAGE_WIDTH = 80;

/** The image on `line`, or null when the line holds anything else. */
export function parseImageLine(line: string): ImageLine | null {
  const match = IMAGE_LINE.exec(line.trim());
  if (match === null) return null;
  const [, rawAlt = '', link = '', caption] = match;
  const [alt = '', ...parts] = rawAlt.split('|');

  let width: number | null = null;
  let crop: CropRect | null = null;
  let rotation: Rotation = 0;
  const extra: string[] = [];
  for (const part of parts) {
    const cropMatch = CROP_PART.exec(part);
    const rotationMatch = ROTATION_PART.exec(part);
    if (WIDTH_PART.test(part)) width = Number(part);
    else if (cropMatch !== null) crop = cropFromParts(cropMatch);
    else if (rotationMatch !== null) rotation = Number(rotationMatch[1]) as Rotation;
    else extra.push(part);
  }
  const shownCaption = caption === undefined || caption.trim() === '' ? null : caption;
  return { alt, width, crop, rotation, caption: shownCaption, extra, link };
}

function cropFromParts(match: RegExpExecArray): CropRect | null {
  const [x, y, width, height] = match.slice(1).map(Number);
  if (x === undefined || y === undefined || width === undefined || height === undefined) return null;
  return { x, y, width, height };
}

export function imageLineText(image: ImageLine): string {
  const parts = [image.alt];
  if (image.width !== null) parts.push(String(image.width));
  if (image.crop !== null) parts.push(`crop=${cropText(image.crop)}`);
  if (image.rotation !== 0) parts.push(`rot=${String(image.rotation)}`);
  parts.push(...image.extra);
  // A `"` would end the Markdown title early.
  const caption = image.caption === null ? '' : ` "${image.caption.replaceAll('"', "'")}"`;
  return `![${parts.join('|')}](${image.link}${caption})`;
}

function cropText(crop: CropRect): string {
  const round = (value: number) => String(Math.round(value * 10) / 10);
  return [crop.x, crop.y, crop.width, crop.height].map(round).join(',');
}

/** True when the image needs drawing: it is cropped or rotated. */
export function isEdited(image: ImageLine): boolean {
  return image.crop !== null || image.rotation !== 0;
}

/** A dragged width, kept between the smallest size and the page width, in whole pixels. */
export function clampImageWidth(width: number, maxWidth: number): number {
  const largest = Math.max(MIN_IMAGE_WIDTH, maxWidth);
  return Math.round(Math.min(Math.max(width, MIN_IMAGE_WIDTH), largest));
}
