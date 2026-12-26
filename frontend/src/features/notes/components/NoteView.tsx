import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useSettings } from '../../../shared/state/SettingsProvider.tsx';
import * as styles from '../../../shared/components/ui/styles.ts';
import { noteTitle } from '../../../shared/utils/names.ts';
import { readNote } from '../../../shared/api.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { addImage } from '../../editor/api.ts';
import { revealInFinder } from '../api.ts';
import { CardProperties } from './CardProperties.tsx';
import { ConflictBar } from './ConflictBar.tsx';
import { NoteEditor } from './NoteEditor.tsx';
import { NoteHeader } from './NoteHeader.tsx';
import { useCodeRunner } from '../../editor/hooks/useCodeRunner.ts';
import { useInlineViews } from '../../database/hooks/useInlineViews.tsx';
import { useNoteSaver } from '../hooks/useNoteSaver.ts';

import { imageMarkdown } from '../utils/attachmentLink.ts';
import { readFrontMatterValue, setFrontMatterValue } from '../utils/frontMatterText.ts';
import { ICON_KEY, isUntitled } from '../utils/pageHeader.ts';
import type { NoteEditorHandle, NoteViewProps } from '../types.ts';
import type { ImageHost } from '../../editor/types.ts';
import type { CardPageRenderer } from '../../database/types.ts';

const DEFAULT_AUTOSAVE_MS = 800;

/** A card stays in its board's folder, so its page offers no move. */
function keepCardInPlace() {
  // Nothing to do: moving happens on the board, by changing the card's column.
}

/** One open note: its icon and title, the editor, autosave and code runs. Remounted for each note. */
export function NoteView({ path, onRename, onMove, onOpenNote, card, ref }: NoteViewProps) {
  const { info, showError } = useVault();
  const { snapshot } = useSettings();
  const editor = useRef<NoteEditorHandle>(null);
  const [initialText, setInitialText] = useState<string | null>(null);
  const [frontMatter, setFrontMatter] = useState('');
  const icon = readFrontMatterValue(frontMatter, ICON_KEY);

  const editorSettings = snapshot?.vault.editor;
  const saver = useNoteSaver(path, editor, editorSettings?.autosaveMs ?? DEFAULT_AUTOSAVE_MS);
  const { start } = saver;
  const codeRunner = useCodeRunner(path);
  // A board card in this note opens as its own note page, in the board's side panel.
  const renderCardPage = useCallback<CardPageRenderer>(
    ({ path: cardPath, onRename: renameCard, statusKey, statusOptions }) => (
      <NoteView
        key={cardPath}
        path={cardPath}
        onRename={renameCard}
        onMove={keepCardInPlace}
        onOpenNote={onOpenNote}
        card={{ statusKey, statusOptions }}
      />
    ),
    [onOpenNote],
  );
  const inlineViews = useInlineViews(path, onOpenNote, renderCardPage);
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

  const onFrontMatter = useCallback((next: string) => {
    setFrontMatter(next);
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
        icon={card === undefined ? icon : undefined}
        onIconChange={changeIcon}
        onRename={(newName) => { void renameAfterSaving(newName); }}
        onTitleDone={() => { editor.current?.focus(); }}
      />
      {card !== undefined && (
        <CardProperties fields={card} frontMatter={frontMatter} onChange={(next) => { editor.current?.setFrontMatter(next); }} />
      )}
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
