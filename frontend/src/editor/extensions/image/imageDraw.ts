import type { ImageLine } from '../../logic/imageLine.ts';

/**
 * Draws `source` into `canvas` the way the note asks: turned by its rotation, then cut to
 * its crop. The image file itself is never changed. The canvas gets the shown pixel size.
 */
export function drawEdited(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number,
  image: Pick<ImageLine, 'crop' | 'rotation'>,
): void {
  const sideways = image.rotation === 90 || image.rotation === 270;
  const turnedWidth = sideways ? naturalHeight : naturalWidth;
  const turnedHeight = sideways ? naturalWidth : naturalHeight;
  const crop = image.crop ?? { x: 0, y: 0, width: 100, height: 100 };
  const cropX = (crop.x / 100) * turnedWidth;
  const cropY = (crop.y / 100) * turnedHeight;

  canvas.width = Math.max(1, Math.round((crop.width / 100) * turnedWidth));
  canvas.height = Math.max(1, Math.round((crop.height / 100) * turnedHeight));
  const context = canvas.getContext('2d');
  if (context === null) return;
  // Move the crop's corner to the origin, then turn the image about the turned image's centre.
  context.translate(-cropX, -cropY);
  context.translate(turnedWidth / 2, turnedHeight / 2);
  context.rotate((image.rotation * Math.PI) / 180);
  context.drawImage(source, -naturalWidth / 2, -naturalHeight / 2);
}

