// What other features may use. Add a line here before importing it from outside.
export { onQuitRequested, quitApp } from './services/appService.ts';
export { exportNoteHtml, exportNoteMarkdown, importBooks, importFiles, importFolder, onBooksImported } from './services/importExportService.ts';
export { revealInFinder } from './services/noteActionsService.ts';
export { NoteTabs } from './components/NoteTabs.tsx';
export { Sidebar } from './components/Sidebar.tsx';
export { type SectionId } from './logic/sections.ts';
export { useNoteWorkspace, type RemoveRequest } from './hooks/useNoteWorkspace.ts';
export { AdoptCard } from './components/AdoptCard.tsx';
export { type NoteActions } from './hooks/useNoteActions.ts';
