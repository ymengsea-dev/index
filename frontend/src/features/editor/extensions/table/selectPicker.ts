import type { EditorView } from '@codemirror/view';
import { iconPath, styles } from '../../../../shared/components/ui/index.ts';
import type { TableShape } from '../../logic/tableCells.ts';
import { nextColor, TABLE_COLORS, type SelectOption, type TableColor } from '../../logic/tableMeta.ts';
import { withCell, withOptions } from '../../logic/tableShape.ts';
import { findTableBlock, focusCell, readTable, tableLines, writeTable, type CellPlace } from './tableEdits.ts';

const panel = 'fixed z-5 flex flex-col w-[calc(var(--space-14)*4)] p-1 rounded-lg bg-surface text-sm shadow-(--shadow-popover)';
const search = 'h-(--control-height) mb-1 px-2 border-0 rounded-sm bg-hover text-ink outline-0';
const row =
  'flex items-center gap-2 w-full h-(--control-height) px-2 border-0 rounded-sm bg-transparent text-ink text-left cursor-pointer hover:bg-hover data-[active=true]:bg-hover';
const hint = 'text-ink-secondary';
const iconButton =
  'inline-flex items-center justify-center size-5 p-0 border-0 rounded-sm bg-transparent text-ink-secondary cursor-pointer hover:bg-hover hover:text-ink';
const dot = 'size-3 rounded-full bg-(--tag)';
/** A select tag; `--tag` is set to one of the table colours. */
export const tagClass = 'inline-flex items-center max-w-full px-2 rounded-sm truncate bg-[color-mix(in_srgb,var(--tag)_24%,transparent)] text-ink';
/** Keeps the picker this far from the window's edge (`--space-2`). */
const EDGE_GAP = 8;
const SVG_NS = 'http://www.w3.org/2000/svg';

let closeOpenPicker: (() => void) | null = null;

/**
 * The options of a select cell under it: type to find one or add a new one, click to
 * choose it. The dot beside an option changes its colour; × deletes it.
 */
export function openSelectPicker(view: EditorView, block: HTMLElement, place: CellPlace) {
  closeOpenPicker?.();
  const cell = block.querySelectorAll('tr')[place.row]?.cells[place.column];
  if (cell === undefined) return;
  const tableStart = tableLines(view, block).first.from;
  // The table is read again for each change, since a change draws it again.
  const current = (): TableShape | null => {
    const shown = findTableBlock(view, tableStart);
    return shown === null ? null : readTable(view, shown);
  };
  const write = (table: TableShape) => {
    const shown = findTableBlock(view, tableStart);
    if (shown !== null) writeTable(view, shown, table);
  };

  const picker = document.createElement('div');
  picker.className = panel;
  const input = document.createElement('input');
  input.className = search;
  input.placeholder = 'Find or add an option';
  input.setAttribute('aria-label', 'Find or add an option');
  const list = document.createElement('div');
  list.setAttribute('role', 'listbox');
  picker.append(input, list);
  let active = 0;

  const close = (refocus: boolean) => {
    picker.remove();
    window.removeEventListener('pointerdown', onPointerDown, true);
    closeOpenPicker = null;
    if (refocus) focusCell(view, tableStart, place);
  };
  const choose = (name: string) => {
    const table = current();
    if (table !== null) write(withCell(table, place.row, place.column, name));
    close(true);
  };
  const render = () => {
    const table = current();
    const options = table?.columns[place.column]?.options ?? [];
    const value = table?.rows[place.row]?.[place.column] ?? '';
    const rows = pickerRows(options, value, input.value.trim());
    active = Math.min(active, Math.max(0, rows.length - 1));
    list.replaceChildren(...rows.map((entry, index) => rowElement(entry, index === active, { choose, recolor, remove })));
  };
  const changeOptions = (change: (options: SelectOption[], table: TableShape) => TableShape) => {
    const table = current();
    const options = table?.columns[place.column]?.options;
    if (table === null || options === null || options === undefined) return;
    write(change(options, table));
    render();
  };
  const recolor = (name: string) => {
    changeOptions((options, table) => withOptions(table, place.column, options.map((option) => (option.name === name ? { ...option, color: colorAfter(option) } : option))));
  };
  // Deleting an option also clears the cells that held it.
  const remove = (name: string) => {
    changeOptions((options, table) => {
      let next = withOptions(table, place.column, options.filter((option) => option.name !== name));
      next.rows.forEach((cells, index) => {
        if (index > 0 && cells[place.column] === name) next = withCell(next, index, place.column, '');
      });
      return next;
    });
  };
  const add = (name: string) => {
    const table = current();
    const options = table?.columns[place.column]?.options ?? [];
    if (table === null) return;
    const withNew = withOptions(table, place.column, [...options, { name, color: nextColor(options) }]);
    write(withCell(withNew, place.row, place.column, name));
    close(true);
  };

  input.addEventListener('input', () => { active = 0; render(); });
  input.addEventListener('keydown', (event) => {
    const rows = [...list.children] as HTMLElement[];
    if (event.key === 'Escape') close(true);
    else if (event.key === 'ArrowDown') active = Math.min(active + 1, rows.length - 1);
    else if (event.key === 'ArrowUp') active = Math.max(active - 1, 0);
    else if (event.key === 'Enter') rows[active]?.click();
    else return;
    event.preventDefault();
    if (picker.isConnected) render();
  });
  list.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('[data-add]');
    if (target?.dataset.add !== undefined) add(target.dataset.add);
  });
  function onPointerDown(event: PointerEvent) {
    if (!(event.target instanceof Node) || !picker.contains(event.target)) close(false);
  }

  document.body.append(picker);
  render();
  placeUnder(picker, cell.getBoundingClientRect());
  input.focus();
  window.addEventListener('pointerdown', onPointerDown, true);
  closeOpenPicker = () => { close(false); };
}

type PickerRow =
  | { readonly kind: 'option'; readonly option: SelectOption; readonly chosen: boolean }
  | { readonly kind: 'add'; readonly name: string; readonly color: TableColor }
  | { readonly kind: 'clear' };

/** The options that match the search, then "Add" for a new name, then "Clear" when the cell has a value. */
function pickerRows(options: readonly SelectOption[], value: string, query: string): PickerRow[] {
  const lower = query.toLowerCase();
  const matches = options.filter((option) => option.name.toLowerCase().includes(lower));
  const rows: PickerRow[] = matches.map((option) => ({ kind: 'option', option, chosen: option.name === value }));
  const exists = options.some((option) => option.name === query);
  if (query !== '' && !exists) rows.push({ kind: 'add', name: query, color: nextColor(options) });
  if (value !== '' && query === '') rows.push({ kind: 'clear' });
  return rows;
}

interface RowActions {
  readonly choose: (name: string) => void;
  readonly recolor: (name: string) => void;
  readonly remove: (name: string) => void;
}

function rowElement(entry: PickerRow, isActive: boolean, actions: RowActions): HTMLElement {
  const element = document.createElement('div');
  element.className = row;
  element.setAttribute('role', 'option');
  element.dataset.active = String(isActive);
  if (entry.kind === 'add') {
    element.dataset.add = entry.name;
    element.append(textSpan('Add', hint), tag(entry.name, entry.color));
    return element;
  }
  if (entry.kind === 'clear') {
    element.append(textSpan('Clear', hint));
    element.addEventListener('click', () => { actions.choose(''); });
    return element;
  }

  const { option } = entry;
  element.setAttribute('aria-selected', String(entry.chosen));
  element.addEventListener('click', () => { actions.choose(option.name); });
  const colorButton = smallButton(`Change colour of ${option.name}`, () => { actions.recolor(option.name); });
  const swatch = document.createElement('span');
  swatch.className = dot;
  swatch.style.setProperty('--tag', `var(--${option.color})`);
  colorButton.append(swatch);
  const deleteButton = smallButton(`Delete ${option.name}`, () => { actions.remove(option.name); });
  deleteButton.append(icon('close'));
  const label = tag(option.name, option.color);
  label.classList.add('mr-auto');
  element.append(label, colorButton, deleteButton);
  return element;
}

/** A select tag, as the cell shows it. */
export function tag(name: string, color: string): HTMLElement {
  const element = document.createElement('span');
  element.className = tagClass;
  element.style.setProperty('--tag', `var(--${color})`);
  element.textContent = name;
  return element;
}

function colorAfter(option: SelectOption) {
  const index = TABLE_COLORS.indexOf(option.color);
  return TABLE_COLORS[(index + 1) % TABLE_COLORS.length] ?? option.color;
}

function smallButton(label: string, run: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = iconButton;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', (event) => {
    // The row behind would choose the option.
    event.stopPropagation();
    run();
  });
  return button;
}

function textSpan(text: string, className: string): HTMLElement {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

function icon(name: 'close'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', styles.icon);
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', iconPath(name));
  svg.append(path);
  return svg;
}

/** Opens under the cell, moved back in when it would run off the window's edge. */
function placeUnder(picker: HTMLElement, box: DOMRect) {
  const { width, height } = picker.getBoundingClientRect();
  const left = Math.min(box.left, window.innerWidth - width - EDGE_GAP);
  const below = box.bottom + EDGE_GAP / 2;
  const top = below + height > window.innerHeight - EDGE_GAP ? box.top - height - EDGE_GAP / 2 : below;
  picker.style.left = `${String(Math.max(EDGE_GAP, left))}px`;
  picker.style.top = `${String(Math.max(EDGE_GAP, top))}px`;
}
