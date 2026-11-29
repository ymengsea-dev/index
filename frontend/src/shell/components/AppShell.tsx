import { useCallback, useEffect, useMemo, useState } from 'react';
import { useIoStatus } from '../../io/index.ts';
import { QuickOpen } from '../../search/index.ts';
import type { SettingsTab } from '../../settings/index.ts';
import { CommandProvider, type CommandTable } from '../../shared/commands/index.ts';
import { isCommandError, type SidebarSide } from '../../shared/ipc/index.ts';
import { Banner, classNames, ConfirmDialog } from '../../shared/ui/index.ts';
import { useSettings } from '../../shared/settings/index.ts';
import { noteRoot, noteTitle, useVault } from '../../shared/vault/index.ts';
import { useOpenView, type ViewTarget } from '../../views/index.ts';
import { exportNoteHtml, exportNoteMarkdown, importBooks, importFiles, importFolder, onBooksImported } from '../api/importExportApi.ts';
import { revealInFinder } from '../api/notesApi.ts';
import { NoteTabs } from './NoteTabs.tsx';
import { SectionPage } from './SectionPage.tsx';
import { Sidebar } from './sidebar/Sidebar.tsx';
import { Toolbar } from './Toolbar.tsx';
import type { SectionId } from '../logic/sections.ts';
import { useHideBrowserMenu } from '../hooks/useHideBrowserMenu.ts';
import { useNoteWorkspace, type RemoveRequest } from '../hooks/useNoteWorkspace.ts';

/** The saved view the user opened, per vault. */
interface ChosenView {
  readonly vaultRoot: string;
  readonly target: ViewTarget;
}

export function AppShell() {
  const vault = useVault();
  const { snapshot, updateVaultSettings } = useSettings();
  const [section, setSection] = useState<SectionId>('notes');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  // Without a vault there are no settings to keep the sidebar's state in.
  const [sidebarWithoutVault, setSidebarWithoutVault] = useState(true);
  const layout = snapshot?.vault.layout ?? null;
  const sidebarOpen = layout?.showSidebar ?? sidebarWithoutVault;
  const sidebarSide = layout?.sidebarSide ?? 'left';
  const [quickOpenVisible, setQuickOpenVisible] = useState(false);
  const [chosenView, setChosenView] = useState<ChosenView | null>(null);
  useHideBrowserMenu();

  const vaultRoot = vault.info?.root ?? null;
  const workspace = useNoteWorkspace(useCallback(() => { setSection('notes'); }, []));
  const { noteRef: noteView, runCodeAtCursor, tabs, actions, askToArchive, newFolder, selectedFolder, selectFolder } = workspace;
  // A selected folder belongs to the notes page; leaving it clears the selection, so one row is active.
  const [seenSection, setSeenSection] = useState(section);
  if (section !== seenSection) {
    setSeenSection(section);
    if (section !== 'notes') selectFolder(null);
  }
  const { openPath, show: showNote } = tabs;
  const openTarget = chosenView !== null && chosenView.vaultRoot === vaultRoot ? chosenView.target : null;
  const viewTarget = section === 'view' ? openTarget : null;
  const openView = useOpenView(viewTarget);

  const showView = useCallback(
    (target: ViewTarget) => {
      if (vaultRoot === null) return;
      setChosenView({ vaultRoot, target });
      setSection('view');
    },
    [vaultRoot],
  );

  const { createNote } = actions;
  const { chooseVault, showError } = vault;
  const openSettings = useCallback((tab: SettingsTab) => {
    setSettingsTab(tab);
    setSection('settings');
  }, []);
  const ioStatus = useIoStatus(useCallback(() => { openSettings('io'); }, [openSettings]));

  // Cancelling is not a problem worth a banner.
  const runIo = useCallback(
    (work: Promise<null>) => {
      work.catch((cause: unknown) => {
        if (!isCommandError(cause) || cause.code !== 'cancelled') showError(cause);
      });
    },
    [showError],
  );

  // PDFs imported from the menu or dropped on the window (R-1): show them, and any problems.
  useEffect(() => {
    const stopListening = onBooksImported((report) => {
      if (report.problems.length > 0) showError(report.problems.join(' '));
      if (report.imported.length > 0) setSection('books');
    });
    return () => {
      void stopListening.then((stop) => {
        stop();
      });
    };
  }, [showError]);
  const hasVault = vaultRoot !== null;
  const hasNote = openPath !== null;
  const { data: viewData, newRow: newNoteInView } = openView;
  const commands = useMemo<CommandTable>(
    () => ({
      'vault.open': { title: 'Open Folder…', shortcut: 'Mod-o', enabled: true, run: () => { void chooseVault(); } },
      'note.new': { title: 'New Note', shortcut: 'Mod-n', enabled: hasVault, run: () => { void createNote(); } },
      'folder.new': { title: 'New Folder', enabled: hasVault, run: () => { newFolder(selectedFolder); } },
      'note.delete': { title: 'Archive Note', shortcut: 'Mod-Backspace', enabled: hasNote, run: () => { if (openPath !== null) askToArchive(openPath); } },
      'code.run': {
        title: 'Run Code Block',
        shortcut: 'Mod-Enter',
        enabled: hasNote && section === 'notes',
        run: runCodeAtCursor,
      },
      'book.import': {
        title: 'Import Books…',
        enabled: hasVault,
        run: () => { importBooks().catch(showError); },
      },
      'io.importFolder': {
        title: 'Import Folder…',
        enabled: hasVault,
        run: () => { openSettings('io'); runIo(importFolder()); },
      },
      'io.importFiles': {
        title: 'Import Files…',
        enabled: hasVault,
        run: () => { openSettings('io'); runIo(importFiles()); },
      },
      'note.exportMarkdown': {
        title: 'Export Markdown…',
        enabled: openPath !== null,
        run: () => { if (openPath !== null) runIo(exportNoteMarkdown(openPath)); },
      },
      'note.exportHtml': {
        title: 'Export HTML…',
        enabled: openPath !== null,
        run: () => { if (openPath !== null) runIo(exportNoteHtml(openPath)); },
      },
      'search.quickOpen': { title: 'Open Note…', shortcut: 'Mod-p', enabled: hasVault, run: () => { setQuickOpenVisible(true); } },
      'sidebar.toggle': {
        title: sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar',
        shortcut: 'Mod-\\',
        enabled: true,
        run: () => {
          if (snapshot === null) {
            setSidebarWithoutVault((open) => !open);
            return;
          }
          // Saved in settings.json, so the sidebar stays as you left it (U-3).
          updateVaultSettings({ ...snapshot.vault, layout: { ...snapshot.vault.layout, showSidebar: !sidebarOpen } });
        },
      },
      'go.notes': { title: 'Notes', shortcut: 'Mod-1', enabled: true, run: () => { setSection('notes'); } },
      'go.search': { title: 'Search', shortcut: 'Mod-Shift-f', enabled: true, run: () => { setSection('search'); } },
      'go.books': { title: 'Books', shortcut: 'Mod-2', enabled: true, run: () => { setSection('books'); } },
      'go.io': { title: 'Import & Export', enabled: true, run: () => { openSettings('io'); } },
      'go.archive': { title: 'Archive', shortcut: 'Mod-3', enabled: true, run: () => { openSettings('archive'); } },
      'app.settings': { title: 'Settings', shortcut: 'Mod-,', enabled: true, run: () => { setSection('settings'); } },
      'view.newNote': {
        title: 'New Note in View',
        shortcut: 'Mod-Shift-n',
        enabled: viewData !== null,
        run: () => {
          void newNoteInView(null).then((path) => {
            if (path !== null) showNote(path);
          });
        },
      },
    }),
    [sidebarOpen, snapshot, updateVaultSettings, chooseVault, showError, runIo, openSettings, openPath, hasVault, hasNote, section, createNote, newFolder, selectedFolder, askToArchive, runCodeAtCursor, viewData, newNoteInView, showNote],
  );

  return (
    <CommandProvider commands={commands}>
      {/* One row the height of the window, so only <main> scrolls, never the whole page. */}
      <div className={classNames('grid h-full grid-rows-[minmax(0,1fr)]', gridColumns(sidebarOpen, sidebarSide))}>
        {sidebarOpen && (
          <div className={classNames('grid min-h-0', sidebarSide === 'right' && 'order-last')}>
            <Sidebar
              current={section}
              openPath={section === 'notes' ? openPath : null}
              onOpenNote={showNote}
              favorites={workspace.favorites}
              menuActions={{
                ...workspace.menuActions,
                exportMarkdown: (path) => { runIo(exportNoteMarkdown(path)); },
                // A note folder is shown as itself, not as its main.md.
                revealInFinder: (path) => { revealInFinder(noteRoot(path)).catch(showError); },
              }}
              onRenameNote={workspace.renameFromSidebar}
              selectedFolder={workspace.selectedFolder}
              onSelectFolder={(path) => {
                selectFolder(path);
                setSection('notes');
              }}
              renamingPath={workspace.renamingPath}
              onRenamingChange={workspace.setRenamingPath}
              onMove={(path, folder) => { void actions.moveNote(path, folder); }}
              side={sidebarSide}
              showStatusBar={layout?.showStatusBar ?? true}
            />
          </div>
        )}
        <div className="flex flex-col min-w-0 min-h-0">
          <Toolbar
            sidebarOnLeft={sidebarOpen && sidebarSide === 'left'}
          />
          {section === 'notes' && (
            <NoteTabs tabs={tabs.tabs} openPath={openPath} onSelect={showNote} onClose={tabs.close} />
          )}
          {vault.error !== null && <Banner message={vault.error} onDismiss={vault.clearError} />}
          <main className="flex flex-1 flex-col min-h-0 overflow-y-auto">
            <SectionPage
              section={section}
              openPath={openPath}
              openView={openView}
              actions={actions}
              noteRef={noteView}
              ioStatus={ioStatus}
              settingsTab={settingsTab}
              onSettingsTabChange={setSettingsTab}
              onOpenNote={showNote}
              onOpenView={showView}
            />
          </main>
        </div>
      </div>
      {workspace.removeRequest !== null && (
        <RemoveDialog request={workspace.removeRequest} onAnswer={workspace.answerRemove} />
      )}
      {quickOpenVisible && <QuickOpen onOpenNote={showNote} onClose={() => { setQuickOpenVisible(false); }} />}
    </CommandProvider>
  );
}

function gridColumns(sidebarOpen: boolean, side: SidebarSide): string {
  if (!sidebarOpen) return 'grid-cols-[minmax(0,1fr)]';
  return side === 'left' ? 'grid-cols-[var(--sidebar-width)_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_var(--sidebar-width)]';
}

function RemoveDialog({ request, onAnswer }: { request: RemoveRequest; onAnswer: (confirmed: boolean) => void }) {
  const title = noteTitle(request.path);
  const isArchive = request.kind === 'archive';
  // Notes end in `.md`; anything else is a folder, which goes with every note in it.
  const what = request.path.endsWith('.md') ? 'It' : 'The folder and every note in it';
  return (
    <ConfirmDialog
      title={isArchive ? `Archive “${title}”?` : `Delete “${title}” for good?`}
      confirmLabel={isArchive ? 'Archive' : 'Delete'}
      onConfirm={() => { onAnswer(true); }}
      onCancel={() => { onAnswer(false); }}
    >
      {isArchive
        ? `${what} moves to the Archive in Settings, where it can be restored until it is removed for good.`
        : `${what} skips the Archive, so it can’t be restored.`}
    </ConfirmDialog>
  );
}
