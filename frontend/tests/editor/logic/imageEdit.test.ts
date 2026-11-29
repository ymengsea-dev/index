/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanCrop, cropForShape, moveCrop, resizeCrop, rotateCrop, rotateImage, shownAspect } from '../../../src/editor/logic/imageEdit.ts';
import type { ImageLine } from '../../../src/editor/logic/imageLine.ts';

const image: ImageLine = { alt: 'cat', width: null, crop: null, rotation: 0, caption: null, extra: [], link: 'cat.png' };

test('four quarter turns come back to the start, crop and all', () => {
  const crop = { x: 10, y: 20, width: 30, height: 40 };
  let turned: ImageLine = { ...image, crop };
  for (let turn = 0; turn < 4; turn++) turned = rotateImage(turned, 'right');
  assert.deepEqual(turned, { ...image, crop });
  assert.deepEqual(rotateCrop(rotateCrop(crop, 'right'), 'left'), crop);
});

test('a right turn moves the top-left corner to the top-right', () => {
  assert.deepEqual(rotateCrop({ x: 0, y: 0, width: 50, height: 25 }, 'right'), { x: 75, y: 0, width: 25, height: 50 });
  assert.equal(rotateImage(image, 'left').rotation, 270);
});

test('a sideways image swaps its aspect', () => {
  assert.equal(shownAspect(400, 200, 0), 2);
  assert.equal(shownAspect(400, 200, 90), 0.5);
});

test('a crop shape is the largest centered box of that ratio', () => {
  // A 2:1 image cropped square: full height, half the width.
  assert.deepEqual(cropForShape(1, 2), { x: 25, y: 0, width: 50, height: 100 });
  assert.deepEqual(cropForShape(null, 2), { x: 0, y: 0, width: 100, height: 100 });
});

test('the crop box stays inside the image when moved or resized', () => {
  const start = { x: 10, y: 10, width: 50, height: 50 };
  assert.deepEqual(moveCrop(start, 80, -30), { x: 50, y: 0, width: 50, height: 50 });
  assert.deepEqual(resizeCrop(start, 'se', 100, 100, null, 1), { x: 10, y: 10, width: 90, height: 90 });
  assert.deepEqual(resizeCrop(start, 'nw', 20, 0, null, 1), { x: 30, y: 10, width: 30, height: 50 });
  // A square box on a square image keeps width and height equal.
  const square = resizeCrop(start, 'se', 10, 0, 1, 1);
  assert.equal(square.width, square.height);
});

test('a crop of the whole image is no crop', () => {
  assert.equal(cleanCrop({ x: 0, y: 0, width: 100, height: 100 }), null);
  assert.notEqual(cleanCrop({ x: 1, y: 0, width: 99, height: 100 }), null);
});
