import { Annotation, ChangeSet, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { runCodeAtCursor, type CodeRunHost } from '../../editor/extensions/code/codeRun.ts';
import { codeRunExtension, codeRunSlot, editorExtensions, lineNumbersExtension, lineNumbersSlot } from '../../editor/extensions/core/extensions.ts';
import type { ImageHost } from '../../editor/extensions/image/imageHost.ts';
import type { InlineViewHost } from '../../database/extensions/inlineViews.ts';
import type { NoteContext } from '../../editor/extensions/core/noteContext.ts';
import { splitFrontMatter } from '../logic/frontMatterText.ts';
import { singleChange } from '../logic/textDiff.ts';

/** Marks edits that came from disk, so they don't count as the user typing. */
const fromDisk = Annotation.define<boolean>();

/** What the note view can ask of the editor. */
export interface NoteEditorHandle {
  getText: () => string;
  /** Starts tracking typing from now and returns the text to save. */
  beginSave: () => string;
  /** Applies what the save changed (such as a new key), keeping any typing since `beginSave`. */
  finishSave: (sentText: string, savedText: string) => void;
  /** Replaces the text with a version from disk, keeping the cursor where it can. */
  replaceText: (text: string) => void;
  /** Runs the code block under the cursor, if it has a runner (E-11). */
  runCodeAtCursor: () => void;
  getFrontMatter: () => string;
  /** Replaces the front matter, such as for a new page icon, and saves it like typing. */
  setFrontMatter: (frontMatter: string) => void;
  focus: () => void;
}

interface NoteEditorProps {
  readonly initialText: string;
  readonly context: NoteContext;
  readonly showLineNumbers: boolean;
  readonly codeRunner: CodeRunHost | null;
  readonly inlineViewHost: InlineViewHost;
  readonly imageHost: ImageHost;
  /** False when the title should take focus first, as for a new note. */
  readonly autoFocus: boolean;
  /** Called with the front matter when the note opens and whenever it changes. */
  readonly onFrontMatter: (frontMatter: string) => void;
  readonly onEdit: () => void;
  readonly onBlur: () => void;
  readonly onSave: () => void;
  /** Gets the final text just before the editor closes. */
  readonly onClose: (text: string) => void;
  readonly ref: Ref<NoteEditorHandle>;
}

/**
 * CodeMirror 6 inside React. React never re-renders the text; CodeMirror owns it.
 * CodeMirror holds only the body: front matter is kept beside it, so the page reads clean.
 */
export function NoteEditor(props: NoteEditorProps) {
  const { initialText, context, showLineNumbers, codeRunner, inlineViewHost, imageHost, autoFocus, onFrontMatter, onEdit, onBlur, onSave, onClose, ref } = props;
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const frontMatter = useRef(splitFrontMatter(initialText).frontMatter);
  // Typing since beginSave(), so a save's own changes can be placed around it.
  const typedSinceSave = useRef<ChangeSet | null>(null);

  // The latest callbacks, so the editor (created once) always calls current code.
  const callbacks = useRef({ onFrontMatter, onEdit, onBlur, onSave, onClose });
  useEffect(() => {
    callbacks.current = { onFrontMatter, onEdit, onBlur, onSave, onClose };
  });

  function setFrontMatterFrom(source: string) {
    if (source === frontMatter.current) return;
    frontMatter.current = source;
    callbacks.current.onFrontMatter(source);
  }

  /** The whole note, as saved: front matter, then the body. */
  function fullText(): string {
    return frontMatter.current + (view.current?.state.doc.toString() ?? '');
  }

  useEffect(() => {
    if (container.current === null) return;
    const editor = new EditorView({
      parent: container.current,
      state: EditorState.create({
        doc: splitFrontMatter(initialText).body,
        extensions: [
          editorExtensions({
            context,
            showLineNumbers,
            codeRunner,
            inlineViewHost,
            imageHost,
            onSave: () => { callbacks.current.onSave(); },
          }),
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return;
            if (typedSinceSave.current !== null) {
              typedSinceSave.current = typedSinceSave.current.compose(update.changes);
            }
            const isTyping = update.transactions.some((transaction) => transaction.annotation(fromDisk) !== true);
            if (isTyping) callbacks.current.onEdit();
          }),
          EditorView.domEventHandlers({
            blur: () => {
              callbacks.current.onBlur();
            },
          }),
        ],
      }),
    });
    view.current = editor;
    callbacks.current.onFrontMatter(frontMatter.current);
    if (autoFocus) editor.focus();
    return () => {
      callbacks.current.onClose(frontMatter.current + editor.state.doc.toString());
      editor.destroy();
      view.current = null;
    };
    // The editor is created once per note; NoteView remounts it for another note.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: lineNumbersSlot.reconfigure(lineNumbersExtension(showLineNumbers)) });
  }, [showLineNumbers]);

  useEffect(() => {
    view.current?.dispatch({ effects: codeRunSlot.reconfigure(codeRunExtension(codeRunner)) });
  }, [codeRunner]);

  useImperativeHandle(ref, () => ({
    getText: fullText,

    beginSave: () => {
      const doc = view.current?.state.doc;
      typedSinceSave.current = ChangeSet.empty(doc?.length ?? 0);
      return fullText();
    },

    finishSave: (sentText, savedText) => {
      const editor = view.current;
      const typed = typedSinceSave.current;
      typedSinceSave.current = null;
      const sent = splitFrontMatter(sentText);
      const saved = splitFrontMatter(savedText);
      // A new icon picked during the save stays; the next save sends it.
      if (frontMatter.current === sent.frontMatter) setFrontMatterFrom(saved.frontMatter);

      const change = singleChange(sent.body, saved.body);
      if (editor === null || change === null) return;
      // The change is relative to the sent text; map it past anything typed since.
      let changes = ChangeSet.of([change], sent.body.length);
      if (typed !== null) changes = changes.map(typed);
      editor.dispatch({ changes, annotations: fromDisk.of(true) });
    },

    replaceText: (text) => {
      const editor = view.current;
      if (editor === null) return;
      const parts = splitFrontMatter(text);
      setFrontMatterFrom(parts.frontMatter);
      const change = singleChange(editor.state.doc.toString(), parts.body);
      if (change !== null) editor.dispatch({ changes: change, annotations: fromDisk.of(true) });
    },

    runCodeAtCursor: () => {
      if (view.current !== null) runCodeAtCursor(view.current);
    },

    getFrontMatter: () => frontMatter.current,

    setFrontMatter: (next) => {
      setFrontMatterFrom(next);
      callbacks.current.onEdit();
    },

    focus: () => {
      view.current?.focus();
    },
  }));

  return <div ref={container} className="select-text cursor-text" />;
}
