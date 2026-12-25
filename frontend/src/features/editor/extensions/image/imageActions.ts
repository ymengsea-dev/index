import type { EditorView } from '@codemirror/view';
import type { IconName } from '../../../../shared/components/ui/index.ts';
import { SIZE_PRESETS, rotateImage } from '../../logic/imageEdit.ts';
import { clampImageWidth, imageLineText, isEdited, parseImageLine, type ImageLine } from '../../logic/imageLine.ts';
import { imageHost } from './imageHost.ts';
import { openCropBox } from './cropBox.ts';
import type { MenuEntry, SizeChoice } from '../core/blockMenu.ts';

/** One picture block: where its line is, and the file it shows. */
export interface ShownImage {
  readonly view: EditorView;
  /** Where the image's line starts now. Edits redraw the block, so it is asked each time. */
  readonly lineStart: () => number;
  /** The image's vault path. */
  readonly path: string;
  readonly url: string;
}

const captionInput =
  'block w-full mt-1 py-1 px-2 border border-rule rounded-sm bg-surface text-ink-secondary text-sm [font:inherit]';

/** The image's line now. */
function currentLine(shown: ShownImage) {
  const line = shown.view.state.doc.lineAt(shown.lineStart());
  const image = parseImageLine(line.text);
  return image === null ? null : { line, image };
}

/** Rewrites the image's line. The note changes; the image file never does. */
export function changeImage(shown: ShownImage, change: (image: ImageLine) => ImageLine): void {
  const found = currentLine(shown);
  if (found === null) return;
  const text = imageLineText(change(found.image));
  if (text === found.line.text) return;
  shown.view.dispatch({ changes: { from: found.line.from, to: found.line.to, insert: text }, userEvent: 'input.image' });
}

/** Deletes the image's line, with its line break, from the note. */
function removeImage(shown: ShownImage): void {
  const found = currentLine(shown);
  if (found === null) return;
  const { doc } = shown.view.state;
  const to = Math.min(found.line.to + 1, doc.length);
  shown.view.dispatch({ changes: { from: found.line.from, to }, userEvent: 'delete.image' });
}

const SIZE_CHOICES: readonly SizeChoice[] = [
  { label: 'Small', letter: 'S', width: SIZE_PRESETS.small },
  { label: 'Medium', letter: 'M', width: SIZE_PRESETS.medium },
  { label: 'Large', letter: 'L', width: SIZE_PRESETS.large },
  { label: 'Original size', letter: '', icon: 'undo', width: null },
];

/**
 * The right-click menu for one image, read from its line as it is now. Size and rotate
 * keep the menu open, so they can be clicked again; the rest close it.
 */
export function imageMenuEntries(shown: ShownImage): MenuEntry[] {
  const found = currentLine(shown);
  if (found === null) return [];
  const { image } = found;
  const host = shown.view.state.facet(imageHost);
  const pageWidth = shown.view.contentDOM.clientWidth;
  const action = (label: string, icon: IconName, run: () => void): MenuEntry => ({ kind: 'action', label, icon, run });
  const adjust = (label: string, icon: IconName, run: () => void): MenuEntry => ({ kind: 'action', label, icon, run, keepOpen: true });

  const entries: MenuEntry[] = [
    {
      kind: 'sizes',
      choices: SIZE_CHOICES,
      current: image.width,
      pick: (width) => {
        changeImage(shown, (current) => ({ ...current, width: width === null ? null : clampImageWidth(width, pageWidth) }));
      },
    },
    { kind: 'separator' },
    action('Crop…', 'crop', () => { void cropImage(shown, image); }),
    adjust('Rotate left', 'rotateLeft', () => { changeImage(shown, (current) => rotateImage(current, 'left')); }),
    adjust('Rotate right', 'rotateRight', () => { changeImage(shown, (current) => rotateImage(current, 'right')); }),
  ];
  if (isEdited(image)) {
    entries.push(adjust('Reset crop and rotation', 'undo', () => { changeImage(shown, (current) => ({ ...current, crop: null, rotation: 0 })); }));
  }
  entries.push(
    { kind: 'separator' },
    action(image.caption === null ? 'Add caption' : 'Edit caption', 'caption', () => { editCaption(shown, image); }),
  );
  if (host !== null) {
    entries.push(action('Show in Finder', 'reveal', () => { host.reveal(shown.path).catch(host.showError); }));
  }
  entries.push({ kind: 'separator' }, action('Remove from note', 'trash', () => { removeImage(shown); }));
  return entries;
}

async function cropImage(shown: ShownImage, image: ImageLine) {
  try {
    const result = await openCropBox(shown.url, image);
    if (result === 'cancel') return;
    changeImage(shown, (current) => ({ ...current, crop: result.crop }));
  } catch (cause) {
    shown.view.state.facet(imageHost)?.showError(cause);
  }
}

/** A text box under the picture. Enter or leaving it saves; Escape keeps the old caption. */
export function editCaption(shown: ShownImage, image: ImageLine): void {
  const input = document.createElement('input');
  input.className = captionInput;
  input.value = image.caption ?? '';
  input.placeholder = 'Write a caption';
  input.setAttribute('aria-label', 'Caption');
  const block = blockOf(shown);
  if (block === null) return;
  // Hidden while editing, and back again when the edit is cancelled.
  const oldCaption = block.querySelector<HTMLElement>('.cm-image-caption');
  if (oldCaption !== null) oldCaption.hidden = true;
  block.append(input);
  input.focus();

  let done = false;
  const finish = (save: boolean) => {
    if (done) return;
    done = true;
    input.remove();
    if (!save) {
      if (oldCaption !== null) oldCaption.hidden = false;
      return;
    }
    const caption = input.value.trim();
    changeImage(shown, (current) => ({ ...current, caption: caption === '' ? null : caption }));
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(true);
    else if (event.key === 'Escape') finish(false);
    else return;
    event.preventDefault();
  });
  input.addEventListener('blur', () => { finish(true); });
}

/** The picture block drawn for the image's line now. */
function blockOf(shown: ShownImage): HTMLElement | null {
  const start = shown.lineStart();
  const blocks = shown.view.contentDOM.querySelectorAll<HTMLElement>('.cm-image-block');
  return [...blocks].find((block) => shown.view.posAtDOM(block) === start) ?? null;
}
