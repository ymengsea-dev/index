import { iconPath, styles, type IconName } from '../../../../shared/components/ui/index.ts';
import type { Mark } from '../../logic/inlineMarks.ts';

const bar = 'flex items-center gap-1 p-1 rounded-lg bg-surface text-sm shadow-(--shadow-popover)';
/** Added when the bar floats on its own (table cells); CodeMirror places the note's bar itself. */
export const floatingBar = ['fixed', 'z-5'];
const button =
  'inline-flex items-center justify-center min-w-7 h-7 px-1 border-0 rounded-md bg-transparent text-ink-secondary cursor-pointer hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-pressed:bg-selected aria-pressed:text-accent';
const divider = 'w-px h-5 mx-1 bg-rule';
const SVG_NS = 'http://www.w3.org/2000/svg';
/** Keeps the bar this far from the selection and the window's edge (`--space-2`). */
const GAP = 8;

const MARK_BUTTONS: readonly { mark: Mark; label: string; icon: IconName }[] = [
  { mark: 'bold', label: 'Bold', icon: 'bold' },
  { mark: 'italic', label: 'Italic', icon: 'italic' },
  { mark: 'strike', label: 'Strikethrough', icon: 'strike' },
  { mark: 'highlight', label: 'Highlight', icon: 'highlight' },
];

/** One text size the bar offers; `glyph` is what the button shows, `className` sizes it. */
export interface SizeChoice {
  readonly value: string;
  readonly label: string;
  readonly glyph: string;
  readonly className: string;
}

/** Text alignment the bar can set, for table cells. */
export type TextAlign = 'left' | 'center' | 'right';

export interface ToolbarState {
  /** The marks the whole selection has, shown pressed. */
  readonly marks: ReadonlySet<Mark>;
  readonly sizes: readonly SizeChoice[];
  readonly size: string;
  /** Set where alignment applies (a table column); the bar then shows Left, Center and Right. */
  readonly align?: TextAlign;
}

export interface ToolbarActions {
  readonly toggle: (mark: Mark) => void;
  readonly setSize: (value: string) => void;
  readonly setAlign?: (align: TextAlign) => void;
}

const ALIGN_BUTTONS: readonly { align: TextAlign; label: string; icon: IconName }[] = [
  { align: 'left', label: 'Align left', icon: 'alignLeft' },
  { align: 'center', label: 'Align center', icon: 'alignCenter' },
  { align: 'right', label: 'Align right', icon: 'alignRight' },
];

/**
 * The bar over selected text: Bold, Italic, Strikethrough, Highlight, then text sizes,
 * then alignment where it applies.
 * Its buttons never take the selection away, so a change applies to what is selected.
 */
export function makeToolbar(state: ToolbarState, actions: ToolbarActions): HTMLElement {
  const element = document.createElement('div');
  element.className = bar;
  element.setAttribute('role', 'toolbar');
  element.setAttribute('aria-label', 'Text format');
  element.addEventListener('mousedown', (event) => { event.preventDefault(); });
  fillToolbar(element, state, actions);
  return element;
}

/** Draws the buttons again, as after a change. */
export function fillToolbar(element: HTMLElement, state: ToolbarState, actions: ToolbarActions) {
  const marks = MARK_BUTTONS.map((item) => {
    const control = toolbarButton(item.label, state.marks.has(item.mark), () => { actions.toggle(item.mark); });
    control.append(icon(item.icon));
    return control;
  });
  const line = document.createElement('span');
  line.className = divider;
  const sizes = state.sizes.map((choice) => {
    const control = toolbarButton(choice.label, choice.value === state.size, () => { actions.setSize(choice.value); });
    const glyph = document.createElement('span');
    glyph.className = choice.className;
    glyph.textContent = choice.glyph;
    control.append(glyph);
    return control;
  });
  element.replaceChildren(...marks, line, ...sizes, ...alignButtons(state, actions));
}

function alignButtons(state: ToolbarState, actions: ToolbarActions): HTMLElement[] {
  const { align } = state;
  const { setAlign } = actions;
  if (align === undefined || setAlign === undefined) return [];
  const line = document.createElement('span');
  line.className = divider;
  const buttons = ALIGN_BUTTONS.map((item) => {
    const control = toolbarButton(item.label, item.align === align, () => { setAlign(item.align); });
    control.append(icon(item.icon));
    return control;
  });
  return [line, ...buttons];
}

/** Puts the bar centred above the selection, or below it when there is no room above. */
export function placeToolbar(element: HTMLElement, selection: DOMRect) {
  const { width, height } = element.getBoundingClientRect();
  const centred = selection.left + selection.width / 2 - width / 2;
  const left = Math.min(Math.max(GAP, centred), window.innerWidth - width - GAP);
  const above = selection.top - height - GAP;
  const top = above >= GAP ? above : selection.bottom + GAP;
  element.style.left = `${String(left)}px`;
  element.style.top = `${String(top)}px`;
}

function toolbarButton(label: string, pressed: boolean, run: () => void): HTMLButtonElement {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = button;
  control.title = label;
  control.setAttribute('aria-label', label);
  control.setAttribute('aria-pressed', String(pressed));
  control.addEventListener('click', run);
  return control;
}

function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', styles.icon);
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', iconPath(name));
  svg.append(path);
  return svg;
}
