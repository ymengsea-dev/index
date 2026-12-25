import { styles } from '../../../../shared/components/ui/index.ts';
import { CROP_SHAPES, cleanCrop, cropForShape, moveCrop, resizeCrop, shownAspect, type Corner } from '../../logic/imageEdit.ts';
import type { CropRect, ImageLine } from '../../logic/imageLine.ts';
import { drawEdited } from './imageDraw.ts';

/** What the crop box ends with: a crop (null for the whole image), or nothing when cancelled. */
export type CropResult = { readonly crop: CropRect | null } | 'cancel';

const scrim = 'fixed inset-0 z-5 flex items-center justify-center bg-[color-mix(in_srgb,var(--ink)_40%,transparent)]';
const panel = 'flex flex-col gap-3 p-4 border border-rule rounded-lg bg-surface shadow-(--shadow-popover)';
const stage = 'relative self-center w-fit overflow-hidden select-none touch-none';
const picture = 'block max-w-(--crop-stage-max-width) max-h-(--crop-stage-max-height)';
const box = 'absolute border-2 border-on-accent shadow-(--crop-mask) cursor-move';
const handle = 'absolute size-3 border border-accent rounded-sm bg-surface';
const toolbar = 'flex items-center gap-2';
const CORNERS: Record<Corner, string> = {
  nw: '-top-2 -left-2 cursor-nwse-resize',
  ne: '-top-2 -right-2 cursor-nesw-resize',
  sw: '-bottom-2 -left-2 cursor-nesw-resize',
  se: '-bottom-2 -right-2 cursor-nwse-resize',
};

/**
 * Shows the image as the note turns it, with a crop box to drag and resize, free or in a
 * fixed shape. Resolves when the user applies, resets or cancels.
 */
export async function openCropBox(url: string, image: ImageLine): Promise<CropResult> {
  const source = new Image();
  source.src = url;
  await source.decode();

  const canvas = document.createElement('canvas');
  canvas.className = picture;
  drawEdited(canvas, source, source.naturalWidth, source.naturalHeight, { crop: null, rotation: image.rotation });
  const aspect = shownAspect(source.naturalWidth, source.naturalHeight, image.rotation);

  return new Promise((resolve) => {
    let crop: CropRect = image.crop ?? { x: 0, y: 0, width: 100, height: 100 };
    let ratio: number | null = null;

    const frame = element('div', stage);
    const cropBox = element('div', box);
    frame.append(canvas, cropBox);
    const draw = () => {
      cropBox.style.left = `${String(crop.x)}%`;
      cropBox.style.top = `${String(crop.y)}%`;
      cropBox.style.width = `${String(crop.width)}%`;
      cropBox.style.height = `${String(crop.height)}%`;
    };

    /** Follows one drag, turning pointer pixels into percent of the picture. */
    const follow = (start: PointerEvent, change: (from: CropRect, dx: number, dy: number) => CropRect) => {
      start.preventDefault();
      start.stopPropagation();
      const from = crop;
      const { width, height } = frame.getBoundingClientRect();
      const target = start.currentTarget as HTMLElement;
      target.setPointerCapture(start.pointerId);
      const onMove = (move: PointerEvent) => {
        crop = change(from, ((move.clientX - start.clientX) / width) * 100, ((move.clientY - start.clientY) / height) * 100);
        draw();
      };
      const onUp = () => {
        target.removeEventListener('pointermove', onMove);
        target.removeEventListener('pointerup', onUp);
      };
      target.addEventListener('pointermove', onMove);
      target.addEventListener('pointerup', onUp);
    };

    cropBox.addEventListener('pointerdown', (event) => { follow(event, moveCrop); });
    for (const [corner, place] of Object.entries(CORNERS) as [Corner, string][]) {
      const grip = element('div', `${handle} ${place}`);
      grip.addEventListener('pointerdown', (event) => {
        follow(event, (from, dx, dy) => resizeCrop(from, corner, dx, dy, ratio, aspect));
      });
      cropBox.append(grip);
    }

    const shapes = CROP_SHAPES.map((shape) => {
      const choice = button(shape.label, styles.button, () => {
        ratio = shape.ratio;
        crop = cropForShape(shape.ratio, aspect);
        for (const other of shapes) other.setAttribute('aria-pressed', String(other === choice));
        draw();
      });
      choice.setAttribute('aria-pressed', String(shape.ratio === null));
      return choice;
    });

    const overlay = element('div', scrim);
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Crop image');
    const finish = (result: CropResult) => {
      overlay.remove();
      window.removeEventListener('keydown', onKeyDown, true);
      resolve(result);
    };
    const apply = button('Apply', styles.primaryButton, () => { finish({ crop: cleanCrop(crop) }); });
    const actions = element('div', toolbar);
    actions.append(
      ...shapes,
      element('span', 'flex-1'),
      button('Reset', styles.quietButton, () => { finish({ crop: null }); }),
      button('Cancel', styles.button, () => { finish('cancel'); }),
      apply,
    );

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') finish('cancel');
      else if (event.key === 'Enter') finish({ crop: cleanCrop(crop) });
      else return;
      event.preventDefault();
      event.stopPropagation();
    }
    window.addEventListener('keydown', onKeyDown, true);

    const content = element('div', panel);
    content.append(frame, actions);
    overlay.append(content);
    document.body.append(overlay);
    draw();
    apply.focus();
  });
}

function element(tag: 'div' | 'span', className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = label;
  node.addEventListener('click', onClick);
  return node;
}
