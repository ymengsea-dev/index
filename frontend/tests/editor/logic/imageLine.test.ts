/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampImageWidth, imageLineText, parseImageLine, type ImageLine } from '../../../src/editor/logic/imageLine.ts';

const plain: ImageLine = { alt: 'cat', width: null, crop: null, rotation: 0, caption: null, extra: [], link: 'assets/cat.png' };

test('a line with only an image reads back, with or without a width', () => {
  assert.deepEqual(parseImageLine('![cat](assets/cat.png)'), plain);
  assert.deepEqual(parseImageLine('  ![cat|320](assets/my%20cat.png) '), { ...plain, width: 320, link: 'assets/my%20cat.png' });
  assert.equal(parseImageLine('See ![cat](assets/cat.png)'), null);
  assert.equal(parseImageLine('![cat](assets/cat.png) and more'), null);
});

test('crop, rotation, caption and unknown parts round-trip', () => {
  const text = '![cat|320|crop=10,0,80.5,100|rot=90|blur](assets/cat.png "On the sofa")';
  const image = parseImageLine(text);

  assert.deepEqual(image, {
    alt: 'cat',
    width: 320,
    crop: { x: 10, y: 0, width: 80.5, height: 100 },
    rotation: 90,
    caption: 'On the sofa',
    extra: ['blur'],
    link: 'assets/cat.png',
  });
  assert.equal(imageLineText(image), text);
});

test('a width is written into the alt text, and quotes never end the caption', () => {
  assert.equal(imageLineText({ ...plain, width: 240 }), '![cat|240](assets/cat.png)');
  assert.equal(imageLineText(plain), '![cat](assets/cat.png)');
  assert.equal(imageLineText({ ...plain, caption: 'a "big" cat' }), `![cat](assets/cat.png "a 'big' cat")`);
});

test('a dragged width stays between the smallest size and the page', () => {
  assert.equal(clampImageWidth(10, 700), 80);
  assert.equal(clampImageWidth(900, 700), 700);
  assert.equal(clampImageWidth(321.6, 700), 322);
});
