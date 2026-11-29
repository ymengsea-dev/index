import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { useSettings } from '../../shared/settings/index.ts';
import { styles } from '../../shared/ui/index.ts';
import { noteTitle, readNote, useVault } from '../../shared/vault/index.ts';
import { addImage, revealInFinder } from '../api/editorApi.ts';
import { ConflictBar } from '../components/ConflictBar.tsx';
import { NoteEditor, type NoteEditorHandle } from '../components/NoteEditor.tsx';
import { NoteHeader } from '../components/NoteHeader.tsx';
import { useCodeRunner } from '../hooks/useCodeRunner.ts';
import type { ViewTarget } from '../../views/index.ts';
import { useInlineViews } from '../hooks/useInlineViews.tsx';
import { useNoteSaver } from '../hooks/useNoteSaver.ts';
import type { ImageHost } from '../extensions/imageHost.ts';
import { imageMarkdown } from '../logic/attachmentLink.ts';
import { readFrontMatterValue, setFrontMatterValue } from '../logic/frontMatterText.ts';
import { ICON_KEY, isUntitled } from '../logic/pageHeader.ts';

const DEFAULT_AUTOSAVE_MS = 800;

/** What the app shell can ask of the open note, for commands such as ⌘↩. */
export interface NoteViewHandle {
  runCodeAtCursor: () => void;
  /** Saves, then moves the note to `folder` (null for the vault root). */
  moveToFolder: (folder: string | null) => void;
  /** Saves, then renames the note, as when the sidebar renames the open note. */
  renameTo: (newName: string) => void;
}

interface NoteViewProps {
  readonly path: string;
  readonly onRename: (newName: string) => void;
  readonly onMove: (folder: string | null) => void;
  /** From a list or board inside the note. */
  readonly onOpenNote: (path: string) => void;
  readonly onOpenView: (target: ViewTarget) => void;
  readonly ref?: Ref<NoteViewHandle>;
}

/** One open note: its icon and title, the editor, autosave and code runs. Remounted for each note. */
export function NoteView({ path, onRename, onMove, onOpenNote, onOpenView, ref }: NoteViewProps) {
  const { info, showError } = useVault();
  const { snapshot } = useSettings();
  const editor = useRef<NoteEditorHandle>(null);
  const [initialText, setInitialText] = useState<string | null>(null);
  const [icon, setIcon] = useState<string | null>(null);

  const editorSettings = snapshot?.vault.editor;
  const saver = useNoteSaver(path, editor, editorSettings?.autosaveMs ?? DEFAULT_AUTOSAVE_MS);
  const { start } = saver;
  const codeRunner = useCodeRunner(path);
  const inlineViews = useInlineViews(path, onOpenNote, onOpenView);
  const images = useMemo<ImageHost>(
    () => ({
      add: async () => {
        try {
          const imagePath = await addImage(path);
          return imagePath === null ? null : imageMarkdown(path, imagePath);
        } catch (cause) {
          showError(cause);
          return null;
        }
      },
      reveal: async (imagePath) => {
        await revealInFinder(imagePath);
      },
      showError,
    }),
    [path, showError],
  );

  // Save first, so a rename or move never leaves edits behind at the old path.
  async function renameAfterSaving(newName: string) {
    await saver.saveNow();
    onRename(newName);
  }

  async function moveAfterSaving(folder: string | null) {
    await saver.saveNow();
    onMove(folder);
  }

  useImperativeHandle(ref, () => ({
    runCodeAtCursor: () => {
      editor.current?.runCodeAtCursor();
    },
    moveToFolder: (folder) => {
      void moveAfterSaving(folder);
    },
    renameTo: (newName) => {
      void renameAfterSaving(newName);
    },
  }));

  const onFrontMatter = useCallback((frontMatter: string) => {
    setIcon(readFrontMatterValue(frontMatter, ICON_KEY));
  }, []);

  // The icon lives in front matter, which the editor saves with the text (V-3).
  function changeIcon(next: string | null) {
    const current = editor.current;
    if (current === null) return;
    current.setFrontMatter(setFrontMatterValue(current.getFrontMatter(), ICON_KEY, next));
  }

  useEffect(() => {
    let cancelled = false;
    readNote(path).then(
      (note) => {
        if (cancelled) return;
        start(note);
        setInitialText(note.content);
      },
      (cause: unknown) => {
        if (!cancelled) showError(cause);
      },
    );
    // Ignore a late answer if another note was opened meanwhile.
    return () => {
      cancelled = true;
    };
  }, [path, showError, start]);

  return (
    <article className={styles.notePage}>
      <NoteHeader
        path={path}
        icon={icon}
        onIconChange={changeIcon}
        onRename={(newName) => { void renameAfterSaving(newName); }}
        onTitleDone={() => { editor.current?.focus(); }}
      />
      {saver.status === 'conflict' && (
        <ConflictBar onKeepMine={() => { void saver.keepMine(); }} onTakeTheirs={() => { void saver.takeTheirs(); }} />
      )}
      {initialText !== null && info !== null && (
        <NoteEditor
          ref={editor}
          initialText={initialText}
          context={{ vaultRoot: info.root, notePath: path }}
          showLineNumbers={editorSettings?.lineNumbers ?? false}
          codeRunner={codeRunner}
          inlineViewHost={inlineViews.host}
          imageHost={images}
          autoFocus={!isUntitled(noteTitle(path))}
          onFrontMatter={onFrontMatter}
          onEdit={saver.onEdit}
          onBlur={() => { void saver.saveNow(); }}
          onSave={() => { void saver.saveNow(); }}
          onClose={saver.saveOnClose}
        />
      )}
      {inlineViews.portals}
    </article>
  );
}
