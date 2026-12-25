import { StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';
import { assetUrl } from '../../../../shared/ipc/index.ts';
import { clampImageWidth, imageLineText, isEdited, parseImageLine, type ImageLine } from '../../logic/imageLine.ts';
import { resolveImagePath } from '../../logic/imagePath.ts';
import { noteContext } from '../core/noteContext.ts';
import { changeImage, imageMenuEntries, type ShownImage } from './imageActions.ts';
import { drawEdited } from './imageDraw.ts';
import { openBlockMenu } from '../core/blockMenu.ts';

/** Arrow keys on a resize handle change the width by this much. */
const KEY_STEP = 16;

/** Which edge a handle sits on. Dragging the left one outward (to the left) also grows the image. */
type Edge = 'left' | 'right';

/**
 * Shows each line that holds only an image as a picture block, like Notion. It stays a
 * picture when the cursor reaches it, so clicks never make it flicker back to text.
 * The handles on its edges resize it; right-click opens its menu (crop, rotate, caption…).
 * Block widgets must come from a state field.
 */
export const imageBlocks = StateField.define<DecorationSet>({
  create: (state) => buildImages(state),
  update: (decorations, transaction) => (transaction.docChanged ? buildImages(transaction.state) : decorations),
  provide: (field) => [
    EditorView.decorations.from(field),
    // The cursor steps over the block, and Backspace removes it whole.
    EditorView.atomicRanges.of((view) => view.state.field(field)),
    EditorView.domEventHandlers({ mousedown: (event, view) => writeBelowLastImage(event, view) }),
  ],
});

/**
 * A click below the note's last line, when that line is an image, adds an empty line
 * under it and puts the cursor there, so writing can go on after the image, like Notion.
 */
function writeBelowLastImage(event: MouseEvent, view: EditorView): boolean {
  if (event.button !== 0) return false;
  const { doc } = view.state;
  const lastLine = doc.line(doc.lines);
  if (parseImageLine(lastLine.text) === null) return false;
  const lastLineBottom = view.documentTop + view.lineBlockAt(lastLine.from).bottom;
  if (event.clientY <= lastLineBottom) return false;

  event.preventDefault();
  view.dispatch({
    changes: { from: doc.length, insert: '\n' },
    selection: { anchor: doc.length + 1 },
    scrollIntoView: true,
  });
  view.focus();
  return true;
}

function buildImages(state: EditorState): DecorationSet {
  const context = state.facet(noteContext);
  if (context === null) return Decoration.none;

  const decorations: Range<Decoration>[] = [];
  for (let number = 1; number <= state.doc.lines; number++) {
    const line = state.doc.line(number);
    const image = parseImageLine(line.text);
    const path = image === null ? null : resolveImagePath(context.notePath, image.link);
    if (image === null || path === null) continue;
    const widget = new ImageBlockWidget(image, path, assetUrl(`${context.vaultRoot}/${path}`));
    decorations.push(Decoration.replace({ widget, block: true }).range(line.from, line.to));
  }
  return Decoration.set(decorations, true);
}

class ImageBlockWidget extends WidgetType {
  readonly image: ImageLine;
  /** The image's vault path. */
  readonly path: string;
  readonly url: string;

  constructor(image: ImageLine, path: string, url: string) {
    super();
    this.image = image;
    this.path = path;
    this.url = url;
  }

  override eq(other: ImageBlockWidget): boolean {
    return other.url === this.url && imageLineText(other.image) === imageLineText(this.image);
  }

  toDOM(view: EditorView): HTMLElement {
    const block = document.createElement('figure');
    block.className = 'cm-image-block';
    const shown: ShownImage = { view, lineStart: () => view.posAtDOM(block), path: this.path, url: this.url };
    const picture = this.picture(view);
    if (this.image.width !== null) picture.style.width = `${String(this.image.width)}px`;
    block.append(picture, resizeHandle(shown, picture, 'left'), resizeHandle(shown, picture, 'right'));
    if (this.image.caption !== null) block.append(caption(this.image.caption));

    block.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      // Pinned to where the line starts now: edits from the open menu redraw this block.
      const start = view.posAtDOM(block);
      const pinned: ShownImage = { ...shown, lineStart: () => start };
      openBlockMenu(event.clientX, event.clientY, 'Image', () => imageMenuEntries(pinned));
    });
    return block;
  }

  /** The editor leaves clicks, drags and typing inside the block alone. */
  override ignoreEvent(): boolean {
    return true;
  }

  /** A plain image, or a canvas when the note crops or turns it. */
  private picture(view: EditorView): HTMLElement {
    const source = document.createElement('img');
    source.src = this.url;
    source.alt = this.image.alt;
    source.draggable = false;
    source.className = 'cm-image';
    // The block grows once the image loads. CodeMirror can miss that (a cached image loads
    // within its 75 ms guard), and then clicks below land on the wrong line.
    source.addEventListener('load', () => {
      view.requestMeasure();
    });
    if (!isEdited(this.image)) return source;

    const canvas = document.createElement('canvas');
    canvas.className = 'cm-image';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', this.image.alt);
    const { image } = this;
    source.addEventListener('load', () => {
      drawEdited(canvas, source, source.naturalWidth, source.naturalHeight, image);
      view.requestMeasure();
    });
    return canvas;
  }
}

function caption(text: string): HTMLElement {
  const element = document.createElement('figcaption');
  element.className = 'cm-image-caption';
  element.textContent = text;
  return element;
}

/** How far an arrow key on a handle changes the width, or null for other keys. */
function widthStep(key: string): number | null {
  if (key === 'ArrowRight') return KEY_STEP;
  if (key === 'ArrowLeft') return -KEY_STEP;
  return null;
}

function resizeHandle(shown: ShownImage, picture: HTMLElement, edge: Edge): HTMLElement {
  const handle = document.createElement('div');
  handle.className = `cm-image-handle cm-image-handle-${edge}`;
  handle.tabIndex = 0;
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-label', 'Resize image');
  const direction = edge === 'right' ? 1 : -1;
  const pageWidth = () => shown.view.contentDOM.clientWidth;
  const saveWidth = (width: number) => {
    changeImage(shown, (image) => ({ ...image, width: clampImageWidth(width, pageWidth()) }));
  };

  handle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = picture.getBoundingClientRect().width;
    const onMove = (move: PointerEvent) => {
      // Shown live through the style; the note changes once, when the drag ends.
      const width = startWidth + (move.clientX - startX) * direction;
      picture.style.width = `${String(clampImageWidth(width, pageWidth()))}px`;
    };
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      saveWidth(picture.getBoundingClientRect().width);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
  });

  handle.addEventListener('keydown', (event) => {
    const step = widthStep(event.key);
    if (step === null) return;
    event.preventDefault();
    saveWidth(picture.getBoundingClientRect().width + step * direction);
  });
  return handle;
}
