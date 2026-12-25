import { syntaxTree } from '@codemirror/language';
import { Facet, StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';
import type { ViewKind } from '../../../shared/ipc/index.ts';
import { readCodeBlock } from '../../editor/logic/codeFence.ts';
import { VIEW_FENCE_LABEL, viewFolderFromCode } from '../logic/viewFence.ts';

/** What the editor needs from the app to make and show views inside a note. NoteView provides it. */
export interface InlineViewHost {
  /** Makes a database folder in the note's folder. Returns its name, or null when it failed. */
  readonly create: (kind: ViewKind) => Promise<string | null>;
  /** Shows the database in `folder` inside `element`, which the editor owns. */
  readonly mount: (element: HTMLElement, folder: string) => void;
  readonly unmount: (element: HTMLElement) => void;
}

export const inlineViewHost = Facet.define<InlineViewHost, InlineViewHost | null>({
  combine: (values) => values[0] ?? null,
});

/**
 * Shows each ```` ```view ```` block as its list or board. The block is atomic, so
 * Backspace removes it whole. Block widgets must come from a state field.
 */
export const inlineViews = StateField.define<DecorationSet>({
  create: (state) => buildViews(state),
  update: (decorations, transaction) => {
    const treeChanged = syntaxTree(transaction.startState) !== syntaxTree(transaction.state);
    const hostChanged = transaction.startState.facet(inlineViewHost) !== transaction.state.facet(inlineViewHost);
    if (transaction.docChanged || treeChanged || hostChanged) return buildViews(transaction.state);
    return decorations;
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    EditorView.atomicRanges.of((view) => view.state.field(field)),
  ],
});

function buildViews(state: EditorState): DecorationSet {
  const host = state.facet(inlineViewHost);
  if (host === null) return Decoration.none;

  const decorations: Range<Decoration>[] = [];
  syntaxTree(state).iterate({
    enter: (node) => {
      if (node.name !== 'FencedCode') return;
      const block = readCodeBlock(state, node.node);
      const id = block.label === VIEW_FENCE_LABEL ? viewFolderFromCode(block.code) : null;
      if (id !== null) {
        const widget = new InlineViewWidget(id, host);
        decorations.push(Decoration.replace({ widget, block: true }).range(block.from, block.end));
      }
      return false;
    },
  });
  return Decoration.set(decorations, true);
}

const resizeObservers = new WeakMap<HTMLElement, ResizeObserver>();

/** An empty box the host fills with React. The default `ignoreEvent` keeps typing in it away from the editor. */
class InlineViewWidget extends WidgetType {
  readonly id: string;
  readonly host: InlineViewHost;

  constructor(id: string, host: InlineViewHost) {
    super();
    this.id = id;
    this.host = host;
  }

  override eq(other: InlineViewWidget): boolean {
    return other.id === this.id && other.host === this.host;
  }

  toDOM(view: EditorView): HTMLElement {
    const element = document.createElement('div');
    element.className = 'cm-inline-view';
    // React changes the view's size without CodeMirror knowing; a stale height leaves the
    // lines below misplaced or cut off, so each resize asks CodeMirror to measure again.
    const observer = new ResizeObserver(() => { view.requestMeasure(); });
    observer.observe(element);
    resizeObservers.set(element, observer);
    this.host.mount(element, this.id);
    return element;
  }

  override destroy(element: HTMLElement): void {
    resizeObservers.get(element)?.disconnect();
    resizeObservers.delete(element);
    this.host.unmount(element);
  }
}
