import { iconPath, styles, type IconName } from '../../../../shared/components/ui/index.ts';

/** One choice of the size control: a preset width, or null for the image's own size. */
export interface SizeChoice {
  readonly label: string;
  /** What the segment shows: a letter such as "S", or an icon when there is one. */
  readonly letter: string;
  readonly icon?: IconName;
  readonly width: number | null;
}

/** One row of a block's menu (an image's right-click menu, a table's ⋯ menu). */
export type MenuEntry =
  | {
      readonly kind: 'action';
      readonly label: string;
      readonly icon: IconName;
      readonly run: () => void;
      /** Stays open afterwards, for changes made a few times in a row, such as rotating. */
      readonly keepOpen?: boolean;
    }
  | {
      readonly kind: 'sizes';
      readonly choices: readonly SizeChoice[];
      /** The image's width now, so its segment shows as chosen. */
      readonly current: number | null;
      readonly pick: (width: number | null) => void;
    }
  | {
      /** A small heading over one or more groups side by side; choosing keeps the menu open. */
      readonly kind: 'choices';
      readonly label: string;
      readonly groups: readonly ChoiceGroup[];
    }
  | { readonly kind: 'separator' };

/** One control of a `choices` section: icon segments, or a row of colour dots. */
export interface ChoiceGroup {
  readonly label: string;
  readonly look: 'segments' | 'swatches';
  readonly choices: readonly Choice[];
  readonly current: string | null;
  readonly pick: (value: string) => void;
}

/** One choice: an icon, or a colour swatch (a CSS colour from a token). */
export interface Choice {
  readonly label: string;
  readonly value: string;
  readonly icon?: IconName;
  readonly swatch?: string;
}

const panel =
  'fixed z-5 flex flex-col min-w-[calc(var(--space-14)*4)] p-1 rounded-lg bg-surface text-sm shadow-(--shadow-popover)';
const row =
  'flex items-center gap-2 w-full h-(--control-height) px-2 border-0 rounded-sm bg-transparent text-ink text-left hover:bg-hover focus-visible:bg-hover focus-visible:outline-0 [&>svg]:text-ink-secondary';
const sizeRow = 'flex items-center justify-between gap-3 h-(--control-height) pl-2';
const sizeLabel = 'text-ink-secondary';
const segments = 'inline-flex gap-1 p-1 rounded-md bg-hover';
const segment =
  'inline-flex items-center justify-center min-w-6 h-5 px-1 border-0 rounded-sm bg-transparent text-ink-secondary text-xs font-medium tabular-nums hover:text-ink focus-visible:outline-0 focus-visible:text-ink aria-checked:bg-surface aria-checked:text-ink';
const section = 'flex flex-col gap-2 px-2 pt-2 pb-1';
const sectionLabel = 'text-xs font-medium text-ink-secondary';
const groupLine = 'flex gap-2';
const segmentGroup = 'flex flex-1 gap-1 p-1 rounded-md bg-hover';
const segmentButton =
  'inline-flex flex-1 items-center justify-center h-6 p-0 border-0 rounded-sm bg-transparent text-ink-secondary hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-checked:bg-surface aria-checked:text-ink';
const swatchGroup = 'flex flex-1 justify-between gap-1';
// The chosen colour gets an ink ring with a gap, so the dot itself stays its true colour.
const swatchButton =
  'inline-flex items-center justify-center size-6 p-0 border-0 rounded-full bg-transparent hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent aria-checked:shadow-[inset_0_0_0_1.5px_var(--ink)]';
/** A colour dot; "No color" passes `transparent` and shows a ring with a slash. */
const swatchDot = 'size-4 rounded-full bg-(--swatch) shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_14%,transparent)]';
const noColorDot =
  'size-4 rounded-full shadow-[inset_0_0_0_1px_var(--ink-faint)] bg-[linear-gradient(135deg,transparent_46%,var(--ink-faint)_46%,var(--ink-faint)_54%,transparent_54%)]';
const separator = 'my-1 mx-2 border-0 border-t border-rule';
const ITEMS = '[role=menuitem], [role=menuitemradio]';
/** Keeps the menu this far from the window's edge (`--space-2`). */
const EDGE_GAP = 8;
const SVG_NS = 'http://www.w3.org/2000/svg';

/** The open menu, so a second right-click replaces it. */
let closeOpenMenu: (() => void) | null = null;

/**
 * Shows a menu at the pointer. Arrows move, Enter chooses, Escape or a click outside closes.
 * `build` is asked again after a choice that keeps the menu open, so it shows the new state.
 * Plain DOM, because it opens from an editor widget that React doesn't own.
 */
export function openBlockMenu(x: number, y: number, label: string, build: () => readonly MenuEntry[]): void {
  closeOpenMenu?.();
  const menu = document.createElement('div');
  menu.className = panel;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  const close = () => {
    menu.remove();
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('pointerdown', onPointerDown, true);
    closeOpenMenu = null;
  };
  /** Draws the rows again, keeping focus on the same place. */
  const render = (focusIndex: number) => {
    const entries = build();
    if (entries.length === 0) {
      close();
      return;
    }
    menu.replaceChildren(...entries.map((entry) => entryElement(entry, close, render)));
    const items = menu.querySelectorAll<HTMLElement>(ITEMS);
    items[Math.min(focusIndex, items.length - 1)]?.focus();
  };
  document.body.append(menu);
  render(0);
  placeInWindow(menu, x, y);

  function onKeyDown(event: KeyboardEvent) {
    const items = [...menu.querySelectorAll<HTMLElement>(ITEMS)];
    const current = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') items[(current + 1) % items.length]?.focus();
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') items[(current - 1 + items.length) % items.length]?.focus();
    else return;
    event.preventDefault();
  }
  function onPointerDown(event: PointerEvent) {
    if (!(event.target instanceof Node) || !menu.contains(event.target)) close();
  }
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('pointerdown', onPointerDown, true);
  closeOpenMenu = close;
}

/** Runs a choice; then closes the menu, or draws it again with the focus kept. */
function choose(button: HTMLElement, close: () => void, render: (focusIndex: number) => void, run: () => void, keepOpen: boolean) {
  if (!keepOpen) {
    close();
    run();
    return;
  }
  const menu = button.closest('[role=menu]');
  const index = menu === null ? 0 : [...menu.querySelectorAll(ITEMS)].indexOf(button);
  run();
  render(index);
}

function entryElement(entry: MenuEntry, close: () => void, render: (focusIndex: number) => void): HTMLElement {
  if (entry.kind === 'separator') {
    const rule = document.createElement('hr');
    rule.className = separator;
    return rule;
  }
  if (entry.kind === 'sizes') return sizeControl(entry, close, render);
  if (entry.kind === 'choices') return choiceControl(entry, close, render);

  const item = menuButton(row, 'menuitem', () => {
    choose(item, close, render, entry.run, entry.keepOpen === true);
  });
  const label = document.createElement('span');
  label.textContent = entry.label;
  item.append(iconElement(entry.icon), label);
  return item;
}

/** "Size" with a segmented S / M / L / original control, the chosen one raised. */
function sizeControl(
  entry: Extract<MenuEntry, { kind: 'sizes' }>,
  close: () => void,
  render: (focusIndex: number) => void,
): HTMLElement {
  const line = document.createElement('div');
  line.className = sizeRow;
  const label = document.createElement('span');
  label.className = sizeLabel;
  label.textContent = 'Size';
  const group = document.createElement('div');
  group.className = segments;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Size');

  for (const choice of entry.choices) {
    // Sizes keep the menu open, so the next size is one click away.
    const button = menuButton(segment, 'menuitemradio', () => {
      choose(button, close, render, () => { entry.pick(choice.width); }, true);
    });
    button.setAttribute('aria-checked', String(choice.width === entry.current));
    button.setAttribute('aria-label', choice.label);
    button.title = choice.label;
    if (choice.icon === undefined) button.textContent = choice.letter;
    else button.append(iconElement(choice.icon));
    group.append(button);
  }
  line.append(label, group);
  return line;
}

/** A small heading, then its groups side by side: segments for Align, dots for Color. */
function choiceControl(
  entry: Extract<MenuEntry, { kind: 'choices' }>,
  close: () => void,
  render: (focusIndex: number) => void,
): HTMLElement {
  const block = document.createElement('div');
  block.className = section;
  const label = document.createElement('span');
  label.className = sectionLabel;
  label.textContent = entry.label;
  const line = document.createElement('div');
  line.className = groupLine;
  line.append(...entry.groups.map((group) => choiceGroup(group, close, render)));
  block.append(label, line);
  return block;
}

function choiceGroup(group: ChoiceGroup, close: () => void, render: (focusIndex: number) => void): HTMLElement {
  const isSwatches = group.look === 'swatches';
  const element = document.createElement('div');
  element.className = isSwatches ? swatchGroup : segmentGroup;
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', group.label);

  for (const choice of group.choices) {
    const button = menuButton(isSwatches ? swatchButton : segmentButton, 'menuitemradio', () => {
      choose(button, close, render, () => { group.pick(choice.value); }, true);
    });
    button.setAttribute('aria-checked', String(choice.value === group.current));
    button.setAttribute('aria-label', choice.label);
    button.title = choice.label;
    if (choice.icon !== undefined) button.append(iconElement(choice.icon));
    if (choice.swatch !== undefined) button.append(swatchElement(choice.swatch));
    element.append(button);
  }
  return element;
}

function swatchElement(color: string): HTMLElement {
  const swatch = document.createElement('span');
  if (color === 'transparent') {
    swatch.className = noColorDot;
    return swatch;
  }
  swatch.className = swatchDot;
  swatch.style.setProperty('--swatch', color);
  return swatch;
}

function menuButton(className: string, role: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.tabIndex = -1;
  button.setAttribute('role', role);
  button.addEventListener('click', onClick);
  return button;
}

function iconElement(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', styles.icon);
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', iconPath(name));
  svg.append(path);
  return svg;
}

/** Opens at the pointer, moved back in when it would run off the window's edge. */
function placeInWindow(menu: HTMLElement, x: number, y: number) {
  const { width, height } = menu.getBoundingClientRect();
  const left = Math.min(x, window.innerWidth - width - EDGE_GAP);
  const top = Math.min(y, window.innerHeight - height - EDGE_GAP);
  menu.style.left = `${String(Math.max(EDGE_GAP, left))}px`;
  menu.style.top = `${String(Math.max(EDGE_GAP, top))}px`;
}
