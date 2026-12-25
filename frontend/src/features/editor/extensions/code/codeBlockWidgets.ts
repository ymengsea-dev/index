import { LanguageDescription } from '@codemirror/language';
import { WidgetType, type EditorView } from '@codemirror/view';
import { withFenceLabel } from '../../logic/codeFence.ts';
import { codeLanguages } from './codeLanguages.ts';

const PLAIN_TEXT = 'Plain text';

/** The label a picked language writes, such as `python`. Runners match it (E-14). */
function labelOf(language: LanguageDescription): string {
  return language.name.toLowerCase();
}

/** A code block's language menu, in place of its opening fence (E-2). */
export class LanguagePicker extends WidgetType {
  /** The label as written after the fence, such as `JS`. */
  readonly label: string;

  constructor(label: string) {
    super();
    this.label = label;
  }

  override eq(other: LanguagePicker): boolean {
    return other.label === this.label;
  }

  toDOM(view: EditorView): HTMLElement {
    const wrapper = document.createElement('span');
    wrapper.className = 'cm-code-language';
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Code language');
    for (const option of this.options()) select.append(option);
    select.addEventListener('change', () => {
      this.setLabel(view, wrapper, select.value);
    });
    // The select is invisible on top of the name, so the menu is as wide as the name.
    const name = document.createElement('span');
    name.textContent = select.selectedOptions[0]?.text ?? PLAIN_TEXT;
    wrapper.append(name, select);
    return wrapper;
  }

  /** Plain text, every known language, and the current label if it isn't one of them. */
  private options(): HTMLOptionElement[] {
    const known = LanguageDescription.matchLanguageName(codeLanguages, this.label, false);
    const current = known === null ? this.label : labelOf(known);
    const options = [new Option(PLAIN_TEXT, '')];
    for (const language of codeLanguages) options.push(new Option(language.name, labelOf(language)));
    if (known === null && this.label !== '') options.push(new Option(this.label, this.label));
    for (const option of options) option.selected = option.value === current;
    return options;
  }

  private setLabel(view: EditorView, dom: HTMLElement, label: string) {
    // Find the fence from the widget itself, so edits above it can't make the position stale.
    const line = view.state.doc.lineAt(view.posAtDOM(dom));
    const text = withFenceLabel(line.text, label);
    if (text === line.text) return;
    view.dispatch({ changes: { from: line.from, to: line.to, insert: text }, userEvent: 'input' });
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

/** Copies the block's code. */
export class CopyButton extends WidgetType {
  readonly code: string;

  constructor(code: string) {
    super();
    this.code = code;
  }

  override eq(other: CopyButton): boolean {
    return other.code === this.code;
  }

  toDOM(): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cm-copy-button';
    button.textContent = 'Copy';
    button.setAttribute('aria-label', 'Copy code');
    button.addEventListener('mousedown', (event) => {
      // Keep the cursor where it is instead of moving it onto the fence.
      event.preventDefault();
    });
    button.addEventListener('click', () => {
      void navigator.clipboard.writeText(this.code).then(() => {
        button.textContent = 'Copied';
      });
    });
    return button;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}
