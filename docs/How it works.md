# How it works

A guide to the code, one screen feature at a time. Each step shows the real code that does the work, then explains it.

- Read sections 1, 2 and 3 first. After that, jump to the part you need.
- The file name above each block is a link to that line.
- `// …` means lines were left out.

## Contents

1. [The big picture](#1-the-big-picture)
2. [How to read the code](#2-how-to-read-the-code)
3. [Startup and shared parts](#3-startup-and-shared-parts)
4. [The sidebar](#4-the-sidebar)
5. [Create a new note](#5-create-a-new-note)
6. [Create, rename, move and delete](#6-create-rename-move-and-delete)
7. [Drawing the content](#7-drawing-the-content)
8. [Saving a note](#8-saving-a-note)
9. [Storing files](#9-storing-files)
10. [Settings](#10-settings)
11. [Books](#11-books)
12. [Importing books](#12-importing-books)
13. [The slash menu](#13-the-slash-menu)
14. [Code blocks](#14-code-blocks)
15. [The code runner](#15-the-code-runner)
16. [Lists and boards](#16-lists-and-boards)
17. [Search](#17-search)
18. [How to change things](#18-how-to-change-things)

## 1. The big picture

The app has two halves:

- **UI** (`frontend/src`, React and TypeScript): draws the screen and reacts to you. It cannot touch your disk.
- **Core** (`backend/src`, Rust): reads and writes files, runs programs, searches.

They talk in two ways:

- **Command:** the UI asks and Rust answers, such as "read this note".
- **Event:** Rust tells the UI that something happened, such as "a file changed".

```
You click
  → components/   draws the button
  → hooks/        decides what to do
  → api.ts        invoke('command_name')
  ───────────── border between TypeScript and Rust ─────────────
  → commands.rs   receives the call
  → service.rs    does the work
  → your vault    plain files on disk
```

The **vault** is the folder that holds your notes. The files in it are the only real data. Everything else can be rebuilt from them.

### The border, in code

Every command goes through this one function:

[frontend/src/shared/ipc/client.ts](../frontend/src/shared/ipc/client.ts#L6)

```ts
/** Calls a Rust command. Only `api.ts` files use this, never `@tauri-apps/api` directly. */
export function invoke<K extends CommandId>(id: K, args: CommandMap[K]['args']): Promise<CommandMap[K]['result']> {
  return tauriInvoke<CommandMap[K]['result']>(id, args);
}
```

`CommandMap` lists each command with its arguments and result, so TypeScript catches a wrong call:

[frontend/src/shared/ipc/types.ts](../frontend/src/shared/ipc/types.ts#L118)

```ts
export interface CommandMap {
  app_info: { args: NoArgs; result: AppInfo };
  app_quit: { args: NoArgs; result: null };
  vault_choose: { args: NoArgs; result: VaultInfo | null };
  vault_restore: { args: NoArgs; result: VaultInfo | null };
  vault_tree: { args: NoArgs; result: TreeEntry[] };
```

### Screen map

```
┌──────────────────┬─────────────────────────────────────────┐
│                  │ Toolbar            app/Toolbar.tsx      │
│ Sidebar          ├─────────────────────────────────────────┤
│                  │ NoteTabs           workspace/NoteTabs   │
│  Favorites       ├─────────────────────────────────────────┤
│  Library         │ Main area          app/SectionPage.tsx  │
│  Folders, notes  │   one of: NoteView, SearchPage,         │
│  Settings button │           BooksPage, SettingsPage       │
└──────────────────┴─────────────────────────────────────────┘
```

## 2. How to read the code

You only need these few ideas.

### React (the UI)

| You see | It means |
| --- | --- |
| `function Sidebar(props)` returning `<div>…` | a **component**: a piece of screen |
| `const [open, setOpen] = useState(false)` | a value that redraws the screen when changed |
| `useEffect(() => { … }, [path])` | run this after drawing, and again when `path` changes |
| `useCallback`, `useMemo` | remember a function or value between redraws |
| `useRef` | a box that keeps a value without redrawing |
| `useSomething()` | a **hook**: reusable logic |
| `async` / `await` | wait for slow work, such as a Rust call |

### Rust (the core)

| You see | It means |
| --- | --- |
| `#[tauri::command]` | the UI may call this function |
| `Result<NoteFile, VaultError>` | returns a note, or an error |
| `?` after a call | if it failed, stop and return that error |
| `Option<VaultPath>` | a path, or nothing |
| `&VaultPath` | borrow the value without taking it |
| `impl Vault { … }` | functions that belong to `Vault` |

## 3. Startup and shared parts

### Startup

[frontend/src/main.tsx](../frontend/src/main.tsx#L19)

```tsx
createRoot(container).render(
  <StrictMode>
    <VaultProvider>
      <SettingsProvider>
        <AppearanceProvider>
          <ViewsProvider>
            <AppShell />
          </ViewsProvider>
        </AppearanceProvider>
      </SettingsProvider>
    </VaultProvider>
  </StrictMode>,
);
```

The four wrappers are **providers**. A provider holds data that any component inside it can read.

| Provider | Holds | Read it with |
| --- | --- | --- |
| `VaultProvider` | open vault, file tree, error message | `useVault()` |
| `SettingsProvider` | settings | `useSettings()` |
| `AppearanceProvider` | themes, colors, fonts | `useAppearance()` |
| `ViewsProvider` | list and board views | `useViews()` |

`VaultProvider` reopens your last folder when the app starts:

[frontend/src/shared/state/VaultProvider.tsx](../frontend/src/shared/state/VaultProvider.tsx#L45)

```tsx
// Reopen the vault from last time, if there is one (S-1).
useEffect(() => {
  let cancelled = false;
  restoreVault().then(
    async (restored) => {
      if (cancelled) return;
      setOpening(false);
      if (restored === null) return;
      setInfo(restored);
      setTree(await readVaultTree());
    },
    (cause: unknown) => {
      if (cancelled) return;
      setOpening(false);
      showError(cause);
    },
  );
  return () => {
    cancelled = true;
  };
}, [showError]);
```

Rust does the work. It opens the last vault, or creates `~/Index`:

[backend/src/features/workspace/commands.rs](../backend/src/features/workspace/commands.rs#L66)

```rust
/// Opens the vault from last time (S-1). On first launch, or when that folder is gone,
/// opens `~/Index` instead, creating it if needed, so the app always starts with a vault.
#[tauri::command]
pub async fn vault_restore(
    app: AppHandle,
    state: State<'_, AppState>,
) -> CommandResult<Option<VaultInfo>> {
    let app_json = app_json_path(&app)?;
    let last = load_app_settings(&app_json).last_vault;
    if let Some(vault) = last.and_then(|root| Vault::open(root).ok()) {
        let vault = state.open_vault(vault, &app)?;
        return Ok(Some(VaultInfo::of(&vault)));
    }

    let folder = default_vault_folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|error| {
        CommandError::new(
            ErrorCode::Io,
            format!("Couldn't create {}: {error}", folder.display()),
        )
    })?;
    let vault = state.open_vault(Vault::open(&folder)?, &app)?;
    // Remembering is a convenience; failing to write app.json must not block opening.
    let _ = remember_vault(&app_json, vault.root(), &state.app_writer);
    Ok(Some(VaultInfo::of(&vault)))
}
```

Opening a vault also starts two background workers: the **file watcher** and the **search indexer**.

[backend/src/state.rs](../backend/src/state.rs#L32)

```rust
/// Makes `vault` the open vault and starts sending its outside changes to the UI.
pub fn open_vault(&self, vault: Vault, app: &AppHandle) -> CommandResult<Arc<Vault>> {
    // Code from the old vault must not keep running in the background.
    self.runs.stop_all();
    let vault = Arc::new(vault);
    // Lets the editor show images from this vault, and from nowhere else.
    app.asset_protocol_scope()
        .allow_directory(vault.root(), true)
        .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))?;

    let indexer = Arc::new(
        Indexer::start(Arc::clone(&vault), app.clone())
            .map_err(|error| CommandError::new(ErrorCode::Index, error.to_string()))?,
    );

    let emitter = app.clone();
    let watcher_indexer = Arc::clone(&indexer);
    let watcher = vault.watch(move |changes| {
        watcher_indexer.request_sync();
        // The UI may be reloading; a missed event is caught by the next one.
        let _ = emitter.emit(VAULT_CHANGED, changes);
    })?;

    *self.watcher.lock().unwrap_or_else(PoisonError::into_inner) = Some(watcher);
    *self.indexer.lock().unwrap_or_else(PoisonError::into_inner) = Some(indexer);
    *self.vault.lock().unwrap_or_else(PoisonError::into_inner) = Some(Arc::clone(&vault));
    purge_old_archive(Arc::clone(&vault));
    Ok(vault)
}
```

Every command the UI may call is listed in `lib.rs`:

[backend/src/lib.rs](../backend/src/lib.rs#L21)

```rust
.invoke_handler(tauri::generate_handler![
    features::lifecycle::commands::app_info,
    features::lifecycle::quit::app_quit,
    features::workspace::commands::vault_choose,
    features::workspace::commands::vault_restore,
    features::workspace::commands::vault_tree,
```

### AppShell: the center of the UI

`AppShell` remembers which section shows, builds the command table and places the sidebar, toolbar, tabs and main area.

[frontend/src/app/AppShell.tsx](../frontend/src/app/AppShell.tsx#L27)

```tsx
export function AppShell() {
  const vault = useVault();
  const { snapshot, updateVaultSettings } = useSettings();
  const [section, setSection] = useState<SectionId>('notes');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
```

### Commands: buttons and shortcuts

Every user action has an id, such as `note.new`. The table in `AppShell` says what each id does:

[frontend/src/app/AppShell.tsx](../frontend/src/app/AppShell.tsx#L85)

```tsx
'vault.open': { title: 'Open Folder…', shortcut: 'Mod-o', enabled: true, run: () => { void chooseVault(); } },
'note.new': { title: 'New Note', shortcut: 'Mod-n', enabled: hasVault, run: () => { void createNote(); } },
'folder.new': { title: 'New Folder', enabled: hasVault, run: () => { newFolder(selectedFolder); } },
'note.delete': { title: 'Archive Note', shortcut: 'Mod-Backspace', enabled: hasNote, run: () => { if (openPath !== null) askToArchive(openPath); } },
```

A button does not know what it does. It asks for a command by id:

[frontend/src/app/Toolbar.tsx](../frontend/src/app/Toolbar.tsx#L26)

```tsx
function ToolbarButton({ command, icon }: { command: CommandId; icon: IconName }) {
  const { title, shortcut, enabled, run } = useCommand(command);
  const label = shortcut === undefined ? title : `${title} (${formatShortcut(shortcut)})`;
  return (
    <button type="button" className={styles.iconButton} aria-label={title} title={label} disabled={!enabled} onClick={run}>
      <Icon name={icon} />
    </button>
  );
}
```

The same table serves the keyboard:

[frontend/src/shared/state/registry.tsx](../frontend/src/shared/state/registry.tsx#L7)

```tsx
export function CommandProvider({ commands, children }: { commands: CommandTable; children: ReactNode }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // The editor already handled it, such as ⌘↩ running a code block.
      if (event.defaultPrevented) return;
      if (isTextEditingKey(event.key) && isTextField(event.target)) return;
      const match = Object.values(commands).find(
        (command) => command.shortcut !== undefined && matchesShortcut(event, command.shortcut),
      );
      if (match === undefined) return;
      event.preventDefault();
      if (match.enabled) match.run();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [commands]);

  return <CommandContext.Provider value={commands}>{children}</CommandContext.Provider>;
}
```

## 4. The sidebar

**On screen:** the left column.

```
Sidebar.tsx
 ├─ Favorites       FavoriteRow
 ├─ Library         SidebarItem      (list from utils/sections.ts)
 ├─ Vault name  [new folder] [+]     CommandButton
 ├─ FileTree        folders and notes
 └─ IndexStatus, Settings button
```

### Step 1: Rust reads the folders

[backend/src/features/note/tree.rs](../backend/src/features/note/tree.rs#L38)

```rust
fn read_folder(root: &Path, folder: Option<&VaultPath>) -> Result<Vec<TreeEntry>, VaultError> {
    let folder_path = folder.map_or_else(|| root.to_path_buf(), |folder| folder.to_fs_path(root));
    let folder_label = folder.map_or_else(String::new, ToString::to_string);
    let items =
        fs::read_dir(&folder_path).map_err(VaultError::io("read folder", folder_label.clone()))?;

    let mut entries = Vec::new();
    for item in items {
        let item = item.map_err(VaultError::io("read folder", folder_label.clone()))?;
        // Names that are not valid UTF-8 cannot be shown or addressed, so they are skipped.
        let Ok(name) = item.file_name().into_string() else {
            continue;
        };
        if name.starts_with('.') {
            continue;
        }

        let path = VaultPath::child_of(folder, &name)?;
        let file_type = item
            .file_type()
            .map_err(VaultError::io("read", path.to_string()))?;
        if file_type.is_dir() {
            if let Some(entry) = folder_entry(root, path, name)? {
                entries.push(entry);
            }
        } else if file_type.is_file() && is_markdown_name(&name) {
            entries.push(TreeEntry {
                path,
                name,
                kind: TreeEntryKind::Note,
                children: Vec::new(),
            });
        }
    }

    entries.sort_by(compare_entries);
    Ok(entries)
}
```

A folder that holds `main.md` is shown as **one note**, not as a folder:

[backend/src/features/note/tree.rs](../backend/src/features/note/tree.rs#L77)

```rust
/// A note for a folder with `main.md`, nothing for a database folder or a folder
/// without notes, else a plain folder.
fn folder_entry(
    root: &Path,
    path: VaultPath,
    name: String,
) -> Result<Option<TreeEntry>, VaultError> {
    let folder = path.to_fs_path(root);
    if folder.join(DATABASE_FILE).is_file() {
        return Ok(None);
    }
    let children = read_folder(root, Some(&path))?;
    let is_note = folder.join(NOTE_FILE).is_file();
    // Folders of only files, such as `books/` or `attachments/`, have nothing to open here.
    if children.is_empty() && !is_note && !is_empty_folder(&folder) {
        return Ok(None);
    }
    if !is_note {
        return Ok(Some(TreeEntry {
            path,
            name,
            kind: TreeEntryKind::Folder,
            children,
        }));
    }
    let note_parts = children
        .into_iter()
        .filter(|child| child.name != NOTE_FILE && child.name != ASSETS_DIR)
        .collect();
    Ok(Some(TreeEntry {
        path: path.join(NOTE_FILE)?,
        name,
        kind: TreeEntryKind::Note,
        children: note_parts,
    }))
}
```

### Step 2: the UI keeps the result

[frontend/src/shared/state/VaultProvider.tsx](../frontend/src/shared/state/VaultProvider.tsx#L26)

```tsx
const refreshTree = useCallback(async () => {
  try {
    setTree(await readVaultTree());
  } catch (cause) {
    showError(cause);
  }
}, [showError]);
```

After any change, code calls `refreshTree()` and the sidebar redraws.

### Step 3: the sidebar draws it

[frontend/src/features/workspace/components/Sidebar.tsx](../frontend/src/features/workspace/components/Sidebar.tsx#L57)

```tsx
<nav className="flex flex-col flex-1 gap-1 min-h-0 overflow-y-auto pt-4" aria-label="Library">
  {favorites.length > 0 && (
    <>
      <p className={heading}>Favorites</p>
      {favorites.map((path) => {
        const entry = findEntry(tree, path);
        if (entry?.kind !== 'folder') {
          return <FavoriteRow key={path} path={path} isOpen={path === openPath && selectedFolder === null} rowActions={rowActions} />;
        }
        // A favorite folder opens in place, with its notes, and still takes drops.
        const folder = { ...entry, children: treeWithout(entry.children, favorites) };
        return <FileTree key={path} entries={[folder]} openPath={openPath} rowActions={treeActions} drag={dragging} label={entry.name} />;
      })}
    </>
  )}
  <p className={heading}>Library</p>
  {LIBRARY.map((section) => (
    <SidebarItem key={section.id} section={section} current={current} />
  ))}
  {info !== null && (
    <div className={vaultArea} data-drop={dragging?.over === null} {...rootDrop}>
      <div className={vaultHeading}>
        <p className="flex-1 m-0 text-ink-secondary text-xs font-semibold truncate">{info.name}</p>
        <CommandButton command="folder.new" icon="newFolder" />
        <CommandButton command="note.new" icon="plus" />
      </div>
      <FileTree entries={treeWithout(tree, favorites)} openPath={openPath} rowActions={treeActions} drag={dragging} />
    </div>
  )}
</nav>
```

`FileTree` draws folders inside folders by calling itself:

[frontend/src/features/workspace/components/FileTree.tsx](../frontend/src/features/workspace/components/FileTree.tsx#L63)

```tsx
function TreeLevel(props: TreeLevelProps) {
  return props.entries.map((entry) =>
    entry.kind === 'folder' ? <FolderItem key={entry.path} entry={entry} {...props} /> : <NoteItem key={entry.path} entry={entry} {...props} />,
  );
}
```

`FolderItem` draws one folder row, then `TreeLevel` again for its contents:

[frontend/src/features/workspace/components/FileTree.tsx](../frontend/src/features/workspace/components/FileTree.tsx#L103)

```tsx
<li role="treeitem" aria-expanded={isOpen} {...dropProps}>
  {folderRow}
  {isOpen && entry.children.length > 0 && (
    <ul className={list} role="group">
      <TreeLevel {...level} entries={entry.children} depth={depth + 1} />
    </ul>
  )}
</li>
```

### Drag and drop

A press becomes a drag after the pointer moves 4 pixels. On release, `onDrop` moves the note.

[frontend/src/features/workspace/hooks/useTreeDrag.ts](../frontend/src/features/workspace/hooks/useTreeDrag.ts#L28)

```ts
const onMove = (move: PointerEvent) => {
  const far = Math.hypot(move.clientX - startX, move.clientY - startY) >= DRAG_DISTANCE;
  if (current === null && !far) return;
  current = { path, x: move.clientX, y: move.clientY, over: dropTarget(path, move.clientX, move.clientY) };
  setDragging(current);
};
const onUp = () => {
  stop();
  if (current === null) return;
  // The click that follows the release would open the dragged note.
  window.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => { window.removeEventListener('click', swallow, true); }, 0);
  if (current.over !== undefined) onDrop(path, current.over);
```

### Favorites

They are a list of paths in the settings file:

[frontend/src/features/workspace/hooks/useFavorites.ts](../frontend/src/features/workspace/hooks/useFavorites.ts#L16)

```ts
const save = useCallback(
  (change: (favorites: readonly string[]) => string[]) => {
    if (snapshot === null) return;
    const favorites = change(snapshot.vault.favorites);
    // Most renames don't touch a favorite; don't rewrite settings.json for those.
    const before = snapshot.vault.favorites;
    const unchanged = favorites.length === before.length && favorites.every((path, index) => path === before[index]);
    if (unchanged) return;
    updateVaultSettings({ ...snapshot.vault, favorites });
  },
  [snapshot, updateVaultSettings],
);

// …

const toggle = useCallback((path: string) => { save((favorites) => togglePath(favorites, path)); }, [save]);
```

## 5. Create a new note

**On screen:** the `+` button beside the vault name, or Cmd+N.

### Step 1: the button runs the command

[frontend/src/features/workspace/components/Sidebar.tsx](../frontend/src/features/workspace/components/Sidebar.tsx#L120)

```tsx
function CommandButton({ command, icon }: { command: CommandId; icon: IconName }) {
  const { title, shortcut, enabled, run } = useCommand(command);
  const label = shortcut === undefined ? title : `${title} (${formatShortcut(shortcut)})`;
  return (
    <button type="button" className={smallButton} aria-label={title} title={label} disabled={!enabled} onClick={run}>
      <Icon name={icon} />
    </button>
  );
}
```

The `note.new` entry in `AppShell` calls `createNote()`.

### Step 2: choose the folder

[frontend/src/features/workspace/hooks/useNoteWorkspace.ts](../frontend/src/features/workspace/hooks/useNoteWorkspace.ts#L27)

```ts
// New notes go in the selected folder, else next to the open note, else in the vault root.
const openNote = noteTabs.openPath;
const newNoteFolder = selectedFolder ?? (openNote === null ? null : noteLocation(openNote));
```

### Step 3: ask Rust, refresh, open

[frontend/src/features/workspace/hooks/useNoteActions.ts](../frontend/src/features/workspace/hooks/useNoteActions.ts#L13)

```ts
// create a note in a folder: right click + new note
const createNoteIn = useCallback(
  // folder is the path of the folder to create the note
  async (folder: string | null) => {
    try {
      // called to rust throught notesAPI for create a folder like "Untitled/" with the file main.md inside
      const created = await createNoteInFolder(folder);
      await refreshTree(); // relaod sidebar
      // onCreated is a func that "useNoteWorkspace" handed in which open note in editor
      onCreated(created.path);
    } catch (cause) {
      showError(cause);
    }
  },
  [onCreated, refreshTree, showError], // this are the 3 outside thing that func used
);
```

[frontend/src/features/workspace/api.ts](../frontend/src/features/workspace/api.ts#L60)

```ts
export function createNoteInFolder(folder: string | null): Promise<NoteFile> {
  return invoke('note_create', { folder });
}
```

### Step 4: Rust receives the call

[backend/src/features/note/commands.rs](../backend/src/features/note/commands.rs#L50)

```rust
#[tauri::command]
pub async fn note_create(
    folder: Option<VaultPath>,
    state: State<'_, AppState>,
) -> CommandResult<NoteFile> {
    let result = state.vault()?.create_note(folder.as_ref())?;
    state.request_index_sync();
    Ok(result)
}
```

`state.vault()?` gets the open vault. `request_index_sync` makes search see the new note.

### Step 5: Rust makes the file

[backend/src/features/note/service.rs](../backend/src/features/note/service.rs#L90)

```rust
/// Creates `<name>/main.md` in `folder` ("Name 2" when taken) with `properties` and `body`.
/// A `key` among the properties is kept; without one the note gets a new key.
pub fn create_named_note(
    &self,
    folder: Option<&VaultPath>,
    name: &str,
    properties: &[Property],
    body: &str,
) -> Result<NoteFile, VaultError> {
    if let Some(folder) = folder {
        reject_internal(folder)?;
    }
    let content = starting_content(properties)? + body;
    let note_folder = self.create_folder(folder, name)?;
    let path = note_folder.join(NOTE_FILE)?;
    let target = path.to_fs_path(self.root());
    let created = self
        .writer()
        .create_new(&target, content.as_bytes(), path.as_str());
    match created {
        Ok(hash) => Ok(NoteFile {
            path,
            content,
            hash,
        }),
        Err(error) => {
            // The folder is new and empty, so removing it loses nothing.
            let _ = fs::remove_dir(note_folder.to_fs_path(self.root()));
            Err(error)
        }
    }
}
```

A note is a folder with `main.md` inside. If the file cannot be created, the new folder is removed again.

A taken name gets a number:

[backend/src/features/note/service.rs](../backend/src/features/note/service.rs#L123)

```rust
/// Creates an empty folder named `name` in `parent` (or the vault root).
/// A taken name gets a number: "Tasks", "Tasks 2", …
pub fn create_folder(
    &self,
    parent: Option<&VaultPath>,
    name: &str,
) -> Result<VaultPath, VaultError> {
    if let Some(parent) = parent {
        reject_internal(parent)?;
    }
    let name = name.trim();
    if name.is_empty() || name.starts_with('.') || name.contains('/') {
        return Err(VaultError::InvalidPath(name.to_string()));
    }
    for number in 1..=1000 {
        let candidate = numbered_name(name, number);
        let path = VaultPath::child_of(parent, &candidate)?;
        // `create_dir` fails on a taken name, so two calls never share a folder.
        match fs::create_dir(path.to_fs_path(self.root()))
            .map_err(VaultError::io("create", path.as_str()))
        {
            Ok(()) => return Ok(path),
            Err(VaultError::AlreadyExists(_)) => continue,
            Err(error) => return Err(error),
        }
    }
    Err(VaultError::AlreadyExists(name.to_string()))
}
```

### Step 6: the note opens

`onCreated(created.path)` is `tabs.show`. It sets the open path, so `SectionPage` draws a `NoteView` for it (section 7).

## 6. Create, rename, move and delete

### New folder

The folder is created, then its row turns into a text box:

[frontend/src/features/workspace/hooks/useNoteWorkspace.ts](../frontend/src/features/workspace/hooks/useNoteWorkspace.ts#L66)

```ts
const newFolder = useCallback(
  (parent: string | null) => {
    void createFolder(parent).then((created) => {
      if (created !== null) setRenamingPath(created);
    });
  },
  [createFolder],
);
```

[frontend/src/features/workspace/components/RenameField.tsx](../frontend/src/features/workspace/components/RenameField.tsx#L14)

```tsx
function finish(newName: string | null) {
  if (finished.current) return;
  finished.current = true;
  const trimmed = newName?.trim() ?? '';
  onDone(trimmed === '' || trimmed === initialName ? null : trimmed);
}

// …

<input
  ref={input}
  className="flex-1 min-w-0 h-full p-0 border-0 bg-transparent text-ink [font:inherit] outline-0"
  defaultValue={initialName}
  aria-label="Note name"
  onKeyDown={(event) => {
    if (event.key === 'Enter') finish(event.currentTarget.value);
    if (event.key === 'Escape') finish(null);
  }}
  onBlur={(event) => { finish(event.currentTarget.value); }}
/>
```

### Right-click menu

The row calls `openRowMenu`, which records what was clicked and where. `NoteContextMenu` then draws at that point.

[frontend/src/features/workspace/components/FileTree.tsx](../frontend/src/features/workspace/components/FileTree.tsx#L199)

```tsx
export function openRowMenu(event: MouseEvent, path: string, kind: NoteMenuTarget['kind'], rowActions: Pick<NoteRowActions, 'onNoteMenu'>) {
  event.preventDefault();
  rowActions.onNoteMenu({ path, kind, x: event.clientX, y: event.clientY });
}
```

### Rename and move

[frontend/src/features/workspace/hooks/useNoteActions.ts](../frontend/src/features/workspace/hooks/useNoteActions.ts#L72)

```ts
// rename note 
const renameNote = useCallback(
  async (path: string, newName: string) => {
    try {
      // called rust api for rename 
      const renamed = await renameNoteFile(path, newName);
      await refreshTree();
      onPathChanged(path, renamed);
    } catch (cause) {
      showError(cause);
    }
  },
  [onPathChanged, refreshTree, showError],
);
```

[backend/src/features/note/service.rs](../backend/src/features/note/service.rs#L152)

```rust
/// Renames a note or folder in place. A note folder is renamed as a whole;
/// a loose note keeps its `.md` extension.
pub fn rename(&self, path: &VaultPath, new_name: &str) -> Result<VaultPath, VaultError> {
    let root = path.note_root();
    let name = clean_new_name(&root, new_name)?;
    let target = VaultPath::child_of(root.parent().as_ref(), &name)?;
    let moved = self.move_path(&root, &target)?;
    with_note_file(path, moved)
}

// …

/// Moves a note or folder into `folder`, or to the vault root when `folder` is `None`.
pub fn move_into(
    &self,
    path: &VaultPath,
    folder: Option<&VaultPath>,
) -> Result<VaultPath, VaultError> {
    let root = path.note_root();
    if let Some(folder) = folder {
        let inside_itself = folder == &root || folder.as_str().starts_with(&format!("{root}/"));
        if inside_itself {
            return Err(VaultError::InvalidPath(folder.to_string()));
        }
    }
    let target = VaultPath::child_of(folder, root.file_name())?;
    let moved = self.move_path(&root, &target)?;
    with_note_file(path, moved)
}

// …

fn move_path(&self, from: &VaultPath, to: &VaultPath) -> Result<VaultPath, VaultError> {
    reject_internal(from)?;
    reject_internal(to)?;
    if from == to {
        return Ok(to.clone());
    }
    // A stale request (the item already moved) says so, rather than blaming the new name.
    if from.to_fs_path(self.root()).symlink_metadata().is_err() {
        return Err(VaultError::NotFound(from.to_string()));
    }
    let target = to.to_fs_path(self.root());
    // macOS ignores case, so "plan.md" -> "Plan.md" finds itself; that rename is allowed.
    let only_case_changes = from.as_str().eq_ignore_ascii_case(to.as_str());
    if target.symlink_metadata().is_ok() && !only_case_changes {
        return Err(VaultError::AlreadyExists(to.to_string()));
    }
    fs::rename(from.to_fs_path(self.root()), &target)
        .map_err(VaultError::io("move", from.to_string()))?;
    Ok(to.clone())
}
```

`onPathChanged` then updates the tabs, favorites and selected folder.

### Delete

Delete means **archive**. The item moves into `.vault/trash`, with a small file that remembers where it came from:

[backend/src/features/note/trash.rs](../backend/src/features/note/trash.rs#L32)

```rust
/// Moves a note or folder into the trash and returns its trash entry.
pub(crate) fn move_to_trash(root: &Path, path: &VaultPath) -> Result<TrashEntry, VaultError> {
    let deleted_at = now_millis();
    let id = new_id(deleted_at);
    let slot = trash_folder(root).join(&id);
    fs::create_dir_all(&slot).map_err(VaultError::io(
        "create the trash folder for",
        path.to_string(),
    ))?;
    fs::write(slot.join(ORIGIN_FILE), path.as_str())
        .map_err(VaultError::io("delete", path.to_string()))?;

    let source = path.to_fs_path(root);
    if let Err(error) = fs::rename(&source, slot.join(path.file_name())) {
        let _ = fs::remove_dir_all(&slot);
        return Err(VaultError::io("delete", path.to_string())(error));
    }
    Ok(TrashEntry {
        id,
        path: path.clone(),
        deleted_at,
    })
}
```

Restoring moves it back:

[backend/src/features/note/trash.rs](../backend/src/features/note/trash.rs#L77)

```rust
/// Puts a deleted item back where it was. Fails if something new is in its place.
pub(crate) fn restore_from_trash(root: &Path, id: &str) -> Result<VaultPath, VaultError> {
    let folder = trash_folder(root);
    let entry =
        read_entry(&folder, id).ok_or_else(|| VaultError::NotFound(format!("Trash item {id}")))?;
    let target = entry.path.to_fs_path(root);
    if target.symlink_metadata().is_ok() {
        return Err(VaultError::AlreadyExists(entry.path.to_string()));
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(VaultError::io("restore", entry.path.to_string()))?;
    }

    let slot = folder.join(id);
    fs::rename(slot.join(entry.path.file_name()), &target)
        .map_err(VaultError::io("restore", entry.path.to_string()))?;
    let _ = fs::remove_dir_all(&slot);
    Ok(entry.path)
}
```

Old items are removed for good when a vault opens (`purge_old_archive` in `state.rs`).

## 7. Drawing the content

**On screen:** the large area on the right.

`SectionPage` picks the page:

[frontend/src/app/SectionPage.tsx](../frontend/src/app/SectionPage.tsx#L12)

```tsx
export function SectionPage(props: SectionPageProps) {
  const { section, openPath, actions, noteRef, ioStatus, onOpenNote } = props;
  const { settingsTab, onSettingsTabChange } = props;
  switch (section) {
    case 'notes':
      return (
        <NotesPage openPath={openPath} actions={actions} noteRef={noteRef} onOpenNote={onOpenNote} />
      );
    case 'search':
      return <SearchPage onOpenNote={onOpenNote} />;
    case 'books':
      return <BooksPage />;
    case 'settings':
      return <SettingsPage tab={settingsTab} onTabChange={onSettingsTabChange} ioStatus={ioStatus} />;
  }
}
```

```
NoteView.tsx            one open note
 ├─ NoteHeader          icon and title
 ├─ CardProperties      only for board cards
 ├─ ConflictBar         only if the file changed outside the app
 ├─ NoteEditor          the text
 └─ inline views        lists and boards inside the note
```

### Which note is open

[frontend/src/features/workspace/hooks/useNoteTabs.ts](../frontend/src/features/workspace/hooks/useNoteTabs.ts#L28)

```ts
const show = useCallback(
  (path: string | null) => {
    if (path === null) {
      choose(null, tabs);
      return;
    }
    choose(path, openInPlace(tabs, openPath, path));
  },
  [choose, tabs, openPath],
);
```

### Load the text

[frontend/src/features/notes/components/NoteView.tsx](../frontend/src/features/notes/components/NoteView.tsx#L112)

```tsx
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
```

[backend/src/features/workspace/service.rs](../backend/src/features/workspace/service.rs#L88)

```rust
pub fn read_note(&self, path: &VaultPath) -> Result<NoteFile, VaultError> {
    let bytes = fs::read(path.to_fs_path(&self.root))
        .map_err(VaultError::io("read", path.to_string()))?;
    let hash = ContentHash::of(&bytes);
    let content =
        String::from_utf8(bytes).map_err(|_| VaultError::NotText(path.to_string()))?;
    Ok(NoteFile {
        path: path.clone(),
        content,
        hash,
    })
}
```

The **hash** is a fingerprint of the file. It is used when saving.

### Draw the page

[frontend/src/features/notes/components/NoteView.tsx](../frontend/src/features/notes/components/NoteView.tsx#L131)

```tsx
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
```

### The editor

The editor is a library called **CodeMirror**. React creates it once. After that, CodeMirror owns the text.

[frontend/src/features/notes/components/NoteEditor.tsx](../frontend/src/features/notes/components/NoteEditor.tsx#L45)

```tsx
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
```

The note is plain Markdown. It looks formatted because **extensions** hide symbols and draw extra things:

[frontend/src/features/editor/extensions/core/extensions.ts](../frontend/src/features/editor/extensions/core/extensions.ts#L79)

```ts
markdown({ base: markdownLanguage, codeLanguages, extensions: [frontMatter, highlightSyntax] }),
syntaxHighlighting(highlightStyle),
codeBlocks,
codeRun,
livePreview,
imageBlocks,
hiddenSyntax,
quoteExit,
tableBlocks,
noteToolbar,
inlineViews,
slashMenu,
EditorView.lineWrapping,
editorTheme,
```

| You see | Extension |
| --- | --- |
| Hidden `#` and `**`, checkboxes, bullets | `core/livePreview.ts`, `core/widgets.ts` |
| Code blocks | `code/codeBlocks.ts` |
| Tables | `table/tableBlocks.ts` |
| Images | `image/imageBlocks.ts` |
| Lists and boards | `database/extensions/inlineViews.ts` |
| Colors and text sizes | `core/theme.ts` |

### How hiding works

A **decoration** is CodeMirror's word for "draw this text differently". A **widget** is your own element shown in place of text.

[frontend/src/features/editor/extensions/core/livePreview.ts](../frontend/src/features/editor/extensions/core/livePreview.ts#L53)

```ts
function buildDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const editing = linesWithCursor(state);
  const decorations: Range<Decoration>[] = [];

  for (const { from, to } of view.visibleRanges) {
    addBlockMarks(state, from, to, decorations);
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        // Code has its own look (codeBlocks.ts), and so do tables (table/tableBlocks.ts).
        if (node.name === 'FencedCode' || node.name === 'FrontMatter' || node.name === 'Table') return false;
        if (node.name === 'Blockquote') {
          addQuoteLines(state, node, decorations);
          return;
        }
        if (node.name === 'HorizontalRule') {
          decorations.push(Decoration.replace({ widget: new RuleWidget() }).range(node.from, node.to));
          return false;
        }
        if (node.name === 'InlineCode') decorations.push(inlineCode.range(node.from, node.to));
        if (editing.has(state.doc.lineAt(node.from).number)) return;
        decorateNode(state, node, decorations);
      },
    });
  }
  return Decoration.set(decorations, true);
}
```

[frontend/src/features/editor/extensions/core/livePreview.ts](../frontend/src/features/editor/extensions/core/livePreview.ts#L127)

```ts
function decorateNode(state: EditorState, node: SyntaxNodeRef, decorations: Range<Decoration>[]) {
  const parent = node.node.parent?.name;

  if (HIDDEN_MARKS.has(node.name)) {
    decorations.push(hidden.range(node.from, node.to));
  } else if (node.name === 'CodeMark' && parent === 'InlineCode') {
    decorations.push(hidden.range(node.from, node.to));
  } else if (node.name === 'URL' && parent === 'Link') {
    decorations.push(hidden.range(node.from, node.to));
  } else if (node.name === 'Image') {
    // An image alone on its line is a picture block (imageBlocks.ts), always shown.
    if (parseImageLine(state.doc.lineAt(node.from).text) !== null) return;
    const image = imageWidget(state, node);
    if (image !== null) decorations.push(Decoration.replace({ widget: image }).range(node.from, node.to));
  }
}
```

The text never changes here. Only what you see changes.

## 8. Saving a note

You type, the editor calls `onEdit`, and a timer starts (800 ms by default):

[frontend/src/features/notes/hooks/useNoteSaver.ts](../frontend/src/features/notes/hooks/useNoteSaver.ts#L72)

```ts
const onEdit = useCallback(() => {
  if (statusRef.current === 'conflict') return;
  setStatus('unsaved');
  clearTimeout(timer.current);
  timer.current = setTimeout(() => {
    void saveNow();
  }, autosaveMs);
}, [autosaveMs, saveNow, setStatus]);
```

When the timer ends, the note is saved:

[frontend/src/features/notes/hooks/useNoteSaver.ts](../frontend/src/features/notes/hooks/useNoteSaver.ts#L36)

```ts
const writeOnce = useCallback(async () => {
  const current = editor.current;
  const base = baseline.current;
  if (current === null || base === null || statusRef.current === 'conflict') return;

  const sent = current.beginSave();
  if (sent === base.content) {
    current.finishSave(sent, sent);
    setStatus('saved');
    return;
  }
  setStatus('saving');
  try {
    const saved = await saveNote(path, sent, base.hash);
    baseline.current = saved;
    // The saved text can differ from what was sent: the first save adds a `key` (V-4).
    current.finishSave(sent, saved.content);
    setStatus(current.getText() === saved.content ? 'saved' : 'unsaved');
  } catch (cause) {
    current.finishSave(sent, sent);
    if (isCommandError(cause) && cause.code === 'changed-on-disk') {
      setStatus('conflict');
    } else {
      setStatus('unsaved');
      showError(cause);
    }
  }
}, [editor, path, setStatus, showError]);
```

Rust checks that nobody else changed the file:

[backend/src/features/note/service.rs](../backend/src/features/note/service.rs#L17)

```rust
/// Saves an edit from the editor. Adds a `key` on the first real save (V-4).
/// Saving text that matches the file writes nothing, so untouched notes stay byte for byte.
pub fn save_note(
    &self,
    path: &VaultPath,
    content: &str,
    expected: &ContentHash,
) -> Result<NoteFile, VaultError> {
    let on_disk = self.read_note(path)?;
    if &on_disk.hash != expected {
        return Err(VaultError::ChangedOnDisk(path.to_string()));
    }
    if on_disk.content == content {
        return Ok(on_disk);
    }
    let with_key = ensure_key(content)?;
    self.write_checked(path, &with_key, expected)
}

// …

/// Writes `content` only if the file on disk still has the `expected` hash.
pub(crate) fn write_checked(
    &self,
    path: &VaultPath,
    content: &str,
    expected: &ContentHash,
) -> Result<NoteFile, VaultError> {
    reject_internal(path)?;
    let target = path.to_fs_path(self.root());
    let on_disk = fs::read(&target).map_err(VaultError::io("save", path.to_string()))?;
    if &ContentHash::of(&on_disk) != expected {
        return Err(VaultError::ChangedOnDisk(path.to_string()));
    }
    let hash = self
        .writer()
        .write(&target, content.as_bytes(), path.as_str())?;
    Ok(NoteFile {
        path: path.clone(),
        content: content.to_string(),
        hash,
    })
}
```

- Same text: nothing is written.
- File changed on disk: you get `changed-on-disk`, and the UI shows the conflict bar.
- First real save: `ensure_key` adds a `key`, the note's permanent id.

[backend/src/features/note/keys.rs](../backend/src/features/note/keys.rs#L51)

```rust
/// Returns `content` with a new ULID `key`, or unchanged if it already has one.
pub fn ensure_key(content: &str) -> Result<String, VaultError> {
    if has_key(content) {
        return Ok(content.to_string());
    }
    let key = PropertyValue::Text(new_key());
    set_property(content, KEY_PROPERTY, &key)
}
```

The note also saves when you click away (`onBlur`), close it (`saveOnClose`) or quit (`onBeforeQuit`).

## 9. Storing files

### On disk

```
My vault/
  Plan/
    main.md              the note
    assets/              its images
    Board/database.json  a board inside the note
  books/                 imported PDFs
  .vault/
    settings.json        settings (synced)
    settings.local.json  this Mac only: last note, code runners
    reader.json          where you stopped in each book
    themes/              your themes
    trash/               archived notes
    cache/covers/        book covers (rebuildable)
    index/index.db       search index (rebuildable)
```

### A safe path

The UI sends paths as text. `VaultPath` checks each one, so `../` cannot escape the vault:

[backend/src/infrastructure/filesystem/vault_path.rs](../backend/src/infrastructure/filesystem/vault_path.rs#L25)

```rust
pub fn parse(raw: &str) -> Result<Self, VaultError> {
    let trimmed = raw.trim_matches('/');
    if trimmed.is_empty() {
        return Err(VaultError::InvalidPath(raw.to_string()));
    }
    for part in trimmed.split('/') {
        if !is_valid_name(part) {
            return Err(VaultError::InvalidPath(raw.to_string()));
        }
    }
    Ok(Self(trimmed.to_string()))
}
```

### Writing a file safely

[backend/src/infrastructure/filesystem/writer.rs](../backend/src/infrastructure/filesystem/writer.rs#L20)

```rust
/// Replaces `target` with `bytes` atomically.
pub fn write(
    &self,
    target: &Path,
    bytes: &[u8],
    label: &str,
) -> Result<ContentHash, VaultError> {
    let temp = temp_path_for(target);
    write_temp_file(&temp, bytes, label)?;
    if let Err(error) = fs::rename(&temp, target) {
        let _ = fs::remove_file(&temp);
        return Err(VaultError::io("save", label)(error));
    }
    sync_parent_folder(target);
    Ok(self.remember(target, bytes))
}

// …

/// Creates a new file and fails if one already exists at `target`.
pub fn create_new(
    &self,
    target: &Path,
    bytes: &[u8],
    label: &str,
) -> Result<ContentHash, VaultError> {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(target)
        .map_err(VaultError::io("create", label))?;
    file.write_all(bytes)
        .map_err(VaultError::io("create", label))?;
    file.sync_all().map_err(VaultError::io("create", label))?;
    Ok(self.remember(target, bytes))
}
```

`write` fills a temporary file first, then renames it over the old one. A crash never leaves half a note. `create_new` refuses to replace a file.

**Rule:** write note files only through `VaultWriter`.

### Noticing outside changes

If another app edits a note, the watcher tells the UI. It ignores the app's own writes by comparing hashes.

[backend/src/infrastructure/filesystem/watcher.rs](../backend/src/infrastructure/filesystem/watcher.rs#L61)

```rust
/// Turns one changed file-system path into the change the UI cares about.
fn classify(&self, full_path: &Path) -> Option<VaultChange> {
    let path = VaultPath::from_fs_path(self.root(), full_path)?;
    if path.is_internal() {
        let is_settings = SETTINGS_FILES.contains(&path.as_str());
        return (is_settings && !self.is_own_write(full_path)).then_some(VaultChange::Settings);
    }
    // Hidden files include the writer's own temp files.
    if path.as_str().split('/').any(|part| part.starts_with('.')) {
        return None;
    }

    let Ok(metadata) = fs::metadata(full_path) else {
        return Some(VaultChange::Tree); // Removed or renamed away.
    };
    if metadata.is_dir() {
        return Some(VaultChange::Tree);
    }
    // A list or board edited in another app: the index syncs it and open views reload.
    let is_database = path.file_name() == DATABASE_FILE;
    if !(is_database || path.is_markdown()) || self.is_own_write(full_path) {
        return None;
    }
    if is_database {
        return Some(VaultChange::Tree);
    }
    Some(VaultChange::Note { path })
}
```

The UI listens:

[frontend/src/features/notes/hooks/useNoteSaver.ts](../frontend/src/features/notes/hooks/useNoteSaver.ts#L116)

```ts
// An edit in another app: reload if nothing is unsaved, otherwise ask (V-7).
useEffect(
  () =>
    subscribeToChanges((change) => {
      if (change.kind !== 'note' || change.path !== path) return;
      if (statusRef.current === 'saved') void takeTheirs();
```

## 10. Settings

**On screen:** Settings (Cmd+,), with tabs General, Appearance, Archive and Import & Export.

### A control changes a value

[frontend/src/features/settings/components/GeneralSettings.tsx](../frontend/src/features/settings/components/GeneralSettings.tsx#L37)

```tsx
<SettingRow label="Line numbers" detail="Show a number beside every line of a note.">
  <input
    type="checkbox"
    role="switch"
    className={toggle}
    disabled={locked}
    checked={editor.lineNumbers}
    onChange={(event) => {
      onEditorChange({ ...editor, lineNumbers: event.target.checked });
    }}
  />
</SettingRow>
```

`onEditorChange` ends in this function, which saves the whole settings object:

[frontend/src/features/settings/components/SettingsPage.tsx](../frontend/src/features/settings/components/SettingsPage.tsx#L40)

```tsx
const update = (changes: Partial<VaultSettings>) => {
  updateVaultSettings({ ...vault, ...changes });
};
```

### The screen updates first, the file follows

[frontend/src/shared/state/SettingsProvider.tsx](../frontend/src/shared/state/SettingsProvider.tsx#L51)

```tsx
const updateVaultSettings = useCallback(
  (settings: VaultSettings) => {
    setSnapshot((current) => (current === null ? current : { ...current, vault: settings }));
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveVaultSettings(settings).catch((cause: unknown) => {
        showError(cause);
        void reload();
      });
    }, SAVE_DELAY_MS);
  },
  [reload, showError],
);
```

The 300 ms delay means dragging a slider writes the file once.

### Rust checks and writes

[backend/src/features/settings/service.rs](../backend/src/features/settings/service.rs#L149)

```rust
/// Saves the vault settings, keeping every key this version doesn't know.
pub fn save_vault_settings(&self, settings: &VaultSettings) -> Result<(), VaultError> {
    if !AUTOSAVE_MS.contains(&settings.editor.autosave_ms) {
        return Err(VaultError::InvalidProperty("editor.autosaveMs".to_string()));
    }
    if !ARCHIVE_KEEP_DAYS.contains(&settings.archive.keep_days) {
        return Err(VaultError::InvalidProperty("archive.keepDays".to_string()));
    }
    appearance::check(&settings.appearance, &settings.fonts, &settings.layout)?;
    let mut file = JsonFile::load(&self.root().join(VAULT_FILE), "settings.json");
    file.set(
        "/editor/autosaveMs",
        Value::from(settings.editor.autosave_ms),
    );
    file.set(
        "/editor/lineNumbers",
        Value::from(settings.editor.line_numbers),
    );
    appearance::save_look(
        &mut file,
        &settings.appearance,
        &settings.fonts,
        &settings.layout,
    );
    file.set("/archive/keepDays", Value::from(settings.archive.keep_days));
    let favorites: Vec<&str> = settings.favorites.iter().map(VaultPath::as_str).collect();
    file.set("/favorites", Value::from(favorites));
    file.save(self.writer())
}
```

`JsonFile` changes only the keys it is told to, so keys it does not know stay in the file.

### How a setting changes the app

| Setting | Who applies it |
| --- | --- |
| Theme, accent, font, width, density | `AppearanceProvider` |
| Show sidebar, sidebar side | `AppShell` |
| Line numbers | `NoteEditor` |
| Autosave delay | `useNoteSaver` |
| Archive keep days | Rust, when the vault opens |

Line numbers, for example, are swapped inside the running editor:

[frontend/src/features/notes/components/NoteEditor.tsx](../frontend/src/features/notes/components/NoteEditor.tsx#L87)

```tsx
  view.current?.dispatch({ effects: lineNumbersSlot.reconfigure(lineNumbersExtension(showLineNumbers)) });
}, [showLineNumbers]);
```

### Colors and fonts

Settings become CSS variables:

[frontend/src/shared/utils/look.ts](../frontend/src/shared/utils/look.ts#L43)

```ts
/** Every CSS variable the look sets, by name. */
export function lookVariables(settings: VaultSettings, theme: ThemeChoice | undefined, scheme: Scheme): Record<string, string> {
  const palette = withAccent(paletteFor(theme, scheme), settings.appearance.accent);
  const variables: Record<string, string> = { 'color-scheme': scheme };
  for (const [key, variable] of Object.entries(COLOR_VARIABLES)) {
    variables[variable] = palette[key as keyof Palette];
  }

  const { fonts, layout } = settings;
  const family = fonts.family?.trim();
  // Font names are limited to letters, digits, spaces and hyphens in Rust, so quoting is safe.
  variables['--font'] = family === undefined || family === '' ? SYSTEM_FONTS : `"${family}", ${SYSTEM_FONTS}`;
  variables['--editor-text-size'] = `${String(fonts.size)}px`;
  variables['--editor-line-height'] = String(fonts.lineHeight);
  variables['--content-width'] = `${String(layout.contentWidth)}px`;
  variables['--sidebar-width'] = `${String(layout.sidebarWidth)}px`;

  const density = DENSITY[settings.appearance.density];
  variables['--control-height'] = density.controlHeight;
  variables['--row-padding'] = density.rowPadding;
  return variables;
}
```

`AppearanceProvider` puts them on the page:

[frontend/src/shared/state/AppearanceProvider.tsx](../frontend/src/shared/state/AppearanceProvider.tsx#L71)

```tsx
const vaultSettings = snapshot?.vault ?? null;
useEffect(() => {
  if (vaultSettings === null) return;
  const theme = themes.find((choice) => choice.id === vaultSettings.appearance.colors);
  const scheme = resolveScheme(vaultSettings.appearance.theme, systemIsDark);
  const style = document.documentElement.style;
  for (const [name, value] of Object.entries(lookVariables(vaultSettings, theme, scheme))) {
    style.setProperty(name, value);
  }
}, [vaultSettings, themes, systemIsDark]);
```

`app.css` maps the variables to class names such as `bg-paper`, so every component changes at once.

## 11. Books

**On screen:** Books (Cmd+2).

### The library

[frontend/src/features/books/hooks/useBooks.ts](../frontend/src/features/books/hooks/useBooks.ts#L16)

```ts
const reload = useCallback(() => {
  listBooks().then(setBooks, showError);
}, [showError]);
```

[backend/src/features/book/library.rs](../backend/src/features/book/library.rs#L33)

```rust
pub fn library(&self) -> Result<Vec<Book>, VaultError> {
    let mut records = self.book_records();
    let mut books = Vec::new();
    for file in self.book_files()? {
        let record = records.remove(&file.id).unwrap_or_default();
        let has_details = record.pages.is_some() && self.has_book_cover(&file.id);
        books.push(book_from(file.id, file.path, record, has_details));
    }
    books.sort_by(compare_books);
    Ok(books)
}
```

A new book has no cover or title yet, so the UI reads them and sends them to Rust:

[frontend/src/features/books/hooks/useBooks.ts](../frontend/src/features/books/hooks/useBooks.ts#L53)

```ts
async function fillDetails(book: Book): Promise<void> {
  const doc = await openPdf(book.path);
  try {
    const details = await readDetails(doc);
    await saveBookDetails({
      id: book.id,
      title: details.title ?? book.title,
      pages: details.pages,
      cover: Array.from(details.cover),
    });
  } finally {
    closePdf(doc);
  }
}
```

A book's id comes from its contents, so renaming the file keeps your place:

[backend/src/features/book/files.rs](../backend/src/features/book/files.rs#L156)

```rust
/// The `BookId` of the PDF at `file`.
pub fn book_fingerprint(file: &Path) -> io::Result<BookId> {
    let mut reader = File::open(file)?;
    let size = reader.metadata()?.len();
    let mut hasher = blake3::Hasher::new();
    hasher.update(&size.to_le_bytes());

    let mut head = Vec::new();
    (&mut reader).take(SAMPLE_BYTES).read_to_end(&mut head)?;
    hasher.update(&head);
    if size > SAMPLE_BYTES {
        let tail_start = size.saturating_sub(SAMPLE_BYTES).max(SAMPLE_BYTES);
        reader.seek(SeekFrom::Start(tail_start))?;
        let mut tail = Vec::new();
        reader.read_to_end(&mut tail)?;
        hasher.update(&tail);
    }
    Ok(BookId(hasher.finalize().to_hex().to_string()))
}
```

The cards:

[frontend/src/features/books/components/BooksPage.tsx](../frontend/src/features/books/components/BooksPage.tsx#L63)

```tsx
function BookCard({ book, onOpen }: { book: Book; onOpen: () => void }) {
  return (
    <button type="button" className="flex flex-col gap-2 w-full p-0 border-0 bg-transparent text-left" onClick={onOpen}>
      <BookCover book={book} />
      <span className="line-clamp-2 text-base font-medium">{book.title}</span>
      <span className="text-ink-secondary text-sm tabular-nums">{progressText(book)}</span>
    </button>
  );
}
```

### The reader

```
ReaderView.tsx
 ├─ ReaderToolbar    page number, zoom, layout
 ├─ Contents         table of contents
 ├─ Thumbnails       small pages
 └─ PageStack        the pages
      └─ PdfPage     one page, drawn on a canvas
```

**PDF.js** is the library that draws PDFs. Rust sends it the file's bytes:

[frontend/src/features/books/pdf.ts](../frontend/src/features/books/pdf.ts#L33)

```ts
/** Opens a PDF from the vault in PDF.js (R-3). Pass it to `closePdf` when done. */
export async function openPdf(path: string): Promise<PDFDocumentProxy> {
  // Copied into dist/pdfjs by scripts/build.mjs.
  GlobalWorkerOptions.workerSrc = distUrl('pdfjs/pdf.worker.mjs');
  const bytes = await readBook(path);
  const task = getDocument({
    data: new Uint8Array(bytes),
    useWorkerFetch: false,
    BinaryDataFactory: IpcDataFactory,
    // Only names: IpcDataFactory loads the files, but PDF.js asks only when these are set.
    cMapUrl: 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'standard_fonts/',
    // Scanned books use the plain-JS image decoders, because the CSP blocks wasm.
    useWasm: false,
    wasmUrl: distUrl('pdfjs/wasm/'),
  });
  return task.promise;
}
```

Only pages near the screen are drawn, so large books stay fast:

[frontend/src/features/books/components/PageStack.tsx](../frontend/src/features/books/components/PageStack.tsx#L83)

```tsx
function ScrollPages({ doc, pageCount, scale, pageHeight, pageWidth, scrollTop, viewportHeight }: ScrollPagesProps) {
  const { first, last } = visiblePages(pageCount, pageHeight, scrollTop, viewportHeight);
  const shown: number[] = [];
  for (let page = first; page <= last; page++) shown.push(page);

  return (
    // Sizes come from the PDF and the zoom, so they can't be tokens.
    <div className="relative" style={{ height: stackHeight(pageCount, pageHeight), minWidth: pageWidth + PAGE_GAP * 2 }}>
      {shown.map((page) => (
        <div
          key={page}
          className="absolute inset-x-0 flex justify-center"
          style={{ top: PAGE_GAP + (page - 1) * (pageHeight + PAGE_GAP), height: pageHeight }}
        >
          <PdfPage doc={doc} pageNumber={page} scale={scale} />
        </div>
      ))}
    </div>
  );
}
```

Each page is painted on a canvas:

[frontend/src/features/books/components/PdfPage.tsx](../frontend/src/features/books/components/PdfPage.tsx#L9)

```tsx
useEffect(() => {
  let cancelled = false;
  const drawing: { task: RenderTask | null } = { task: null };
  void doc.getPage(pageNumber).then((page) => {
    const element = canvas.current;
    if (cancelled || element === null) return;
    const ratio = window.devicePixelRatio;
    const viewport = page.getViewport({ scale: scale * ratio });
    element.width = Math.ceil(viewport.width);
    element.height = Math.ceil(viewport.height);
    setSize({ width: viewport.width / ratio, height: viewport.height / ratio });
    drawing.task = page.render({ canvas: element, viewport });
    // A cancelled render rejects; that is expected when the page scrolls away.
    drawing.task.promise.catch(() => undefined);
  });
  return () => {
    cancelled = true;
    drawing.task?.cancel();
  };
}, [doc, pageNumber, scale]);
```

Your place is saved 1.5 seconds after you stop:

[frontend/src/features/books/hooks/useReadingPosition.ts](../frontend/src/features/books/hooks/useReadingPosition.ts#L9)

```ts
/** Saves where reading stopped: after a pause, when the book closes and before quitting. */
export function useReadingPosition(bookId: string, spot: ReadingSpot | null) {
  const latest = useRef(spot);
  const lastSaved = useRef<string | null>(null);

  const save = useRef(async () => {
    const current = latest.current;
    if (current === null) return;
    const fingerprint = `${String(current.page)}:${String(current.position)}`;
    if (fingerprint === lastSaved.current) return;
    lastSaved.current = fingerprint;
    await saveReadingPosition(bookId, current).catch(() => {
      // Try again with the next change; reading goes on either way.
      lastSaved.current = null;
    });
  });

  useEffect(() => {
    latest.current = spot;
    const timer = setTimeout(() => {
      void save.current();
    }, SAVE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [spot]);

  useEffect(() => {
    const saveNow = save.current;
    const stopWaiting = onBeforeQuit(saveNow);
    return () => {
      stopWaiting();
      void saveNow();
    };
  }, []);
}
```

## 12. Importing books

### From the button

The `book.import` command calls Rust, which shows the file picker:

[backend/src/features/book/commands.rs](../backend/src/features/book/commands.rs#L38)

```rust
/// Shows the native file picker and copies the chosen PDFs into `books/`. Like a drop on
/// the window, it reports through `books-imported`.
#[tauri::command]
pub async fn book_import(app: AppHandle, state: State<'_, AppState>) -> CommandResult<()> {
    let vault = state.vault()?;
    let dialog = app
        .dialog()
        .file()
        .set_title("Import Books")
        .add_filter("PDF", &["pdf"]);
    let picked = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_files())
        .await
        .map_err(|error| CommandError::new(ErrorCode::Io, error.to_string()))?;
    let sources: Vec<PathBuf> = picked
        .unwrap_or_default()
        .into_iter()
        .filter_map(|file| file.into_path().ok())
        .collect();
    if sources.is_empty() {
        return Ok(());
    }
    let report =
        run_in_background(move || Ok::<_, CommandError>(import_books(&vault, &sources))).await?;
    // The UI may be reloading; the Books page lists the new books when it next loads.
    let _ = app.emit(BOOKS_IMPORTED, report);
    Ok(())
}
```

Each file is checked and copied into `books/`:

[backend/src/features/transfer/imports.rs](../backend/src/features/transfer/imports.rs#L75)

```rust
/// Imports each file, carrying on past the ones that fail.
pub fn import_books(vault: &Vault, sources: &[PathBuf]) -> BookImport {
    let mut report = BookImport::default();
    for source in sources {
        match vault.import_book(source) {
            Ok(path) => report.imported.push(path),
            Err(error) => report.problems.push(error.to_string()),
        }
    }
    report
}
```

[backend/src/features/book/files.rs](../backend/src/features/book/files.rs#L66)

```rust
/// Copies a PDF into `books/`. A name already taken gets a number, so nothing is replaced.
pub fn import_book(&self, source: &Path) -> Result<VaultPath, VaultError> {
    let label = source.display().to_string();
    let name = source
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| is_pdf_name(name))
        .ok_or_else(|| VaultError::NotAPdf(label.clone()))?;
    let bytes = fs::read(source).map_err(VaultError::io("import", label.clone()))?;
    if !bytes.starts_with(PDF_MAGIC) {
        return Err(VaultError::NotAPdf(label));
    }

    let folder = VaultPath::parse(BOOKS_DIR)?;
    fs::create_dir_all(folder.to_fs_path(self.root()))
        .map_err(VaultError::io("create", BOOKS_DIR))?;
    for number in 1..=MAX_COPY_NUMBER {
        let path = folder.join(&numbered_name(name, number))?;
        let created =
            self.writer()
                .create_new(&path.to_fs_path(self.root()), &bytes, path.as_str());
        match created {
            Ok(_) => return Ok(path),
            Err(VaultError::AlreadyExists(_)) => continue,
            Err(error) => return Err(error),
        }
    }
    Err(VaultError::AlreadyExists(format!("{BOOKS_DIR}/{name}")))
}
```

### By dropping files on the window

[backend/src/features/transfer/file_drop.rs](../backend/src/features/transfer/file_drop.rs#L25)

```rust
async fn handle_drop(app: AppHandle, paths: Vec<PathBuf>) {
    let Ok(vault) = app.state::<AppState>().vault() else {
        return;
    };
    let (pdfs, others): (Vec<PathBuf>, Vec<PathBuf>) = paths
        .into_iter()
        .partition(|path| has_extension(path, "pdf"));
    if !pdfs.is_empty() {
        let copied =
            tauri::async_runtime::spawn_blocking(move || import_books(&vault, &pdfs)).await;
        if let Ok(report) = copied {
            let _ = app.emit(BOOKS_IMPORTED, report);
        }
    }

    let mut notes = Vec::new();
    let mut sources = Vec::new();
    for path in others {
        if path.is_dir() {
            sources.push(ImportSource::Folder(path));
        } else if is_zip(&path) {
            sources.push(ImportSource::Zip(path));
        } else if has_extension(&path, "md") || has_extension(&path, "txt") {
            notes.push(path);
        }
    }
    if !notes.is_empty() {
        sources.push(ImportSource::Files(notes));
    }
    for source in sources {
        if let Err(error) = import_in_background(app.clone(), source).await {
            finished(
                &app,
                IoOutcome::Failed {
                    message: error.message,
                },
            );
        }
    }
}
```

### The UI reacts

Both ways send the event `books-imported`:

[frontend/src/app/AppShell.tsx](../frontend/src/app/AppShell.tsx#L69)

```tsx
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
```

`useBooks` listens to the same event and reloads the list.

Note import (folders, Markdown files, ZIP) is in `backend/src/features/transfer/import/`.

## 13. The slash menu

**On screen:** type `/` in a note.

### The entries

[frontend/src/features/editor/utils/slashItems.ts](../frontend/src/features/editor/utils/slashItems.ts#L10)

```ts
export const SLASH_ITEMS: readonly SlashItem[] = [
  { label: 'Text', glyph: icon('textBlock'), text: '', cursor: 0, blankLineBefore: 'never' },
  { label: 'Heading 1', glyph: glyph('H1'), text: '# ', cursor: 2, blankLineBefore: 'never' },
  { label: 'Heading 2', glyph: glyph('H2'), text: '## ', cursor: 3, blankLineBefore: 'never' },
  { label: 'Heading 3', glyph: glyph('H3'), text: '### ', cursor: 4, blankLineBefore: 'never' },
  { label: 'Bulleted list', glyph: icon('bulletList'), text: '- ', cursor: 2, blankLineBefore: 'afterParagraph' },
  { label: 'Numbered list', glyph: icon('numberList'), text: '1. ', cursor: 3, blankLineBefore: 'afterParagraph' },
  { label: 'Task', glyph: icon('taskBox'), text: '- [ ] ', cursor: 6, blankLineBefore: 'never' },
  { label: 'Quote', glyph: icon('quoteBlock'), text: '> ', cursor: 2, blankLineBefore: 'never' },
  { label: 'Code block', glyph: icon('codeBlock'), text: CODE, cursor: 4, blankLineBefore: 'always' },
  { label: 'Table', glyph: icon('table'), text: TABLE, cursor: TABLE.lastIndexOf('\n') + 2, blankLineBefore: 'always' },
  { label: 'Divider', glyph: icon('divider'), text: '---\n', cursor: 4, blankLineBefore: 'always' },
];
```

`text` is what gets inserted. `cursor` is where the cursor lands, counted from the start of `text`.

### When the menu opens

[frontend/src/features/editor/extensions/slash/slashCompletions.ts](../frontend/src/features/editor/extensions/slash/slashCompletions.ts#L14)

```ts
const SLASH_TRIGGER = /(?:^|\s)\/(\w*)$/;

// …

/** The `/` menu's entries for the text before the cursor (E-4). */
export function slashCompletions(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);
  const match = SLASH_TRIGGER.exec(before);
  if (match === null) return null;

  const typed = match[1] ?? '';
  const options = [...SLASH_ITEMS.map((item) => toCompletion(item)), ...imageCompletions(context), ...viewCompletions(context)];
  // The range starts at the `/`, so CodeMirror's own filter would match "/" against the
  // labels and hide every item. Filter here by what was typed after the `/` instead.
  return {
    from: context.pos - typed.length - 1,
    options: options.filter((option) => matchesTyped(option.label, typed)),
    filter: false,
  };
}
```

### What happens when you pick one

[frontend/src/features/editor/extensions/slash/slashCompletions.ts](../frontend/src/features/editor/extensions/slash/slashCompletions.ts#L115)

```ts
function insertItem(view: EditorView, item: InsertedText, from: number, to: number) {
  const { insert, cursor } = slashInsertion(view.state, item, from, to);
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.cursor(cursor),
    userEvent: 'input.complete',
  });
}
```

[frontend/src/features/editor/extensions/slash/slashCompletions.ts](../frontend/src/features/editor/extensions/slash/slashCompletions.ts#L124)

```ts
/** The text that replaces the `/` command between `from` and `to`, and where the cursor goes. */
export function slashInsertion(state: EditorState, item: InsertedText, from: number, to: number) {
  const line = state.doc.lineAt(from);
  const startsLine = line.text.slice(0, from - line.from).trim() === '';
  const lineAbove = line.number > 1 ? state.doc.line(line.number - 1).text : '';

  // Blocks start on their own line, with an empty line above when they need one.
  let prefix = startsLine ? '' : '\n';
  const lineAboveHasText = startsLine ? lineAbove.trim() !== '' : true;
  // The text the block lands under: the line above, or this line's text before the `/`.
  const textAboveEnd = startsLine ? line.from - 1 : from;
  if (needsBlankLine(state, item.blankLineBefore, lineAboveHasText, textAboveEnd)) prefix += '\n';

  // A block at the very end gets a line after it, so the cursor can leave it.
  const atEnd = to === state.doc.length;
  const suffix = item.blankLineBefore === 'always' && atEnd && !item.text.endsWith('\n') ? '\n' : '';
  const insert = prefix + item.text + suffix;
  return { insert, cursor: from + prefix.length + item.cursor };
}
```

A slash command only **inserts text**. `Heading 1` inserts `# `, and the editor extensions make it look like a heading.

`Image`, `List view` and `Board view` first ask Rust to create something:

[frontend/src/features/editor/extensions/slash/slashCompletions.ts](../frontend/src/features/editor/extensions/slash/slashCompletions.ts#L96)

```ts
/** Inserts text that takes a moment to make, such as a new view or a copied image. */
async function insertLater(
  view: EditorView,
  from: number,
  to: number,
  blankLineBefore: BlankLineBefore,
  makeText: () => Promise<string | null>,
) {
  const typed = view.state.sliceDoc(from, to);
  const text = await makeText();
  if (text === null || !view.dom.isConnected) return;

  // Typing meanwhile may have moved the `/` text; then insert at the cursor.
  const stillThere = view.state.sliceDoc(from, to) === typed;
  const cursor = view.state.selection.main.head;
  const block = { text, cursor: text.length, blankLineBefore };
  insertItem(view, block, stillThere ? from : cursor, stillThere ? to : cursor);
}
```

The menu is registered here:

[frontend/src/features/editor/extensions/slash/slashMenu.ts](../frontend/src/features/editor/extensions/slash/slashMenu.ts#L92)

```ts
/** Typing `/` opens a menu of blocks to insert (E-4). */
export const slashMenu: Extension = [
  autocompletion({
    override: [slashCompletions],
    icons: false,
    addToOptions: [{ render: renderGlyph, position: 20 }],
  }),
  slashMenuTheme,
];
```

## 14. Code blocks

**On screen:** text between three backticks.

### Find the blocks

[frontend/src/features/editor/extensions/code/codeBlocks.ts](../frontend/src/features/editor/extensions/code/codeBlocks.ts#L34)

```ts
function buildDecorations(view: EditorView): DecorationSet {
  const decorations: Range<Decoration>[] = [];
  const seenBlocks = new Set<number>();

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (node) => {
        if (node.name !== 'FencedCode') return;
        // A block can span two visible ranges; decorate it once.
        if (!seenBlocks.has(node.from)) {
          seenBlocks.add(node.from);
          decorations.push(...decorateBlock(view.state, node.from, node.to));
        }
        return false;
      },
    });
  }
  return Decoration.set(decorations, true);
}
```

### Style one block

[frontend/src/features/editor/extensions/code/codeBlocks.ts](../frontend/src/features/editor/extensions/code/codeBlocks.ts#L56)

```ts
function decorateBlock(state: EditorState, from: number, to: number): Range<Decoration>[] {
  const doc = state.doc;
  const first = doc.lineAt(from);
  const last = doc.lineAt(to);
  const hasClosingFence = last.number > first.number && /^\s*(```|~~~)/.test(last.text);
  const lastCodeLine = hasClosingFence ? last.number - 1 : last.number;

  const label = fenceLabel(first.text.replace(/^\s*(```+|~~~+)/, ''));
  const picker = Decoration.replace({ widget: new LanguagePicker(label) });
  const ranges: Range<Decoration>[] = [headLine.range(first.from), picker.range(first.from, first.to)];
  for (let number = first.number + 1; number <= lastCodeLine; number++) {
    const line = doc.line(number);
    const codeLine = Decoration.line({ class: 'cm-code-line', attributes: { 'data-line': String(number - first.number) } });
    ranges.push(codeLine.range(line.from));
  }
  if (hasClosingFence) ranges.push(closingFenceLine.range(last.from), hidden.range(last.from, last.to));

  const code = lastCodeLine > first.number ? doc.sliceString(doc.line(first.number + 1).from, doc.line(lastCodeLine).to) : '';
  ranges.push(Decoration.widget({ widget: new CopyButton(code), side: 1 }).range(first.to));
  return ranges;
}
```

The opening backticks are replaced by the language menu, and a Copy button is added. Both are in `codeBlockWidgets.ts`.

### Read the language and code

[frontend/src/features/editor/utils/codeFence.ts](../frontend/src/features/editor/utils/codeFence.ts#L35)

```ts
/** Reads a `FencedCode` syntax node. The code is the lines between the fences. */
export function readCodeBlock(state: EditorState, node: SyntaxNode): CodeBlock {
  const doc = state.doc;
  const first = doc.lineAt(node.from);
  const last = doc.lineAt(node.to);
  const hasClosingFence = last.number > first.number && /^\s*(```|~~~)/.test(last.text);
  const lastCodeLine = hasClosingFence ? last.number - 1 : last.number;
  const code = lastCodeLine > first.number ? doc.sliceString(doc.line(first.number + 1).from, doc.line(lastCodeLine).to) : '';

  const info = node.getChild('CodeInfo');
  const label = info === null ? '' : fenceLabel(doc.sliceString(info.from, info.to));
  return { from: node.from, end: last.to, label, code };
}
```

## 15. The code runner

**On screen:** the Run button on a code block, or Cmd+Enter.

```
RunButton / Cmd+Enter → runBlock → useCodeRunner → api.ts → code_run → run::start → Program
                                                 output ← RunEvent ← Program::wait
```

### Step 1: a run starts in one place only

[frontend/src/features/editor/extensions/code/codeRun.ts](../frontend/src/features/editor/extensions/code/codeRun.ts#L94)

```ts
// The only place a run starts: the Run button and ⌘↩ both end up here.
function runBlock(view: EditorView, blockFrom: number) {
  const host = view.state.facet(codeRunHost);
  const block = codeBlockStartingAt(view.state, blockFrom);
  if (host === null || block === null || !host.labels.has(block.label)) return;
  // Don't start a block again while it is running (E-12).
  if (isRunning(view.state, block.from)) return;
  host.start(view, block);
}
```

### Step 2: the hook calls Rust

[frontend/src/features/editor/hooks/useCodeRunner.ts](../frontend/src/features/editor/hooks/useCodeRunner.ts#L68)

```ts
function startRun(view: EditorView, block: CodeBlock, path: string, activeRuns: Set<string>) {
  runCount += 1;
  const runId = `run-${String(Date.now())}-${String(runCount)}`;
  activeRuns.add(runId);
  // Once the note closes, its editor is gone and the rest of the output is dropped.
  const show = (effect: StateEffect<unknown>) => {
    if (activeRuns.has(runId)) view.dispatch({ effects: effect });
  };

  view.dispatch({ effects: runStarted.of({ runId, blockFrom: block.from }) });
  const onEvent = (event: RunEvent) => {
    show(runEvent.of({ runId, event }));
    if (event.kind === 'finished') activeRuns.delete(runId);
  };
  const request = { runId, path, language: block.label, code: block.code };
  startCodeRun(request, onEvent).catch((cause: unknown) => {
    // Saying no to the safety question just removes the panel.
    const declined = isCommandError(cause) && cause.code === 'declined';
    show(declined ? runCleared.of(runId) : runFailed.of({ runId, message: errorMessage(cause) }));
    activeRuns.delete(runId);
  });
}
```

A **channel** lets one call send many messages back:

[frontend/src/features/editor/api.ts](../frontend/src/features/editor/api.ts#L12)

```ts
/** Starts a run; output arrives in order through `onEvent` until a `finished` event (E-12). */
export function startCodeRun(request: CodeRunRequest, onEvent: (event: RunEvent) => void): Promise<null> {
  const channel = createChannel<RunEvent>(onEvent);
  return invoke('code_run', { ...request, onEvent: channel });
}
```

### Step 3: the command

[backend/src/features/code/commands.rs](../backend/src/features/code/commands.rs#L16)

```rust
/// The fence labels that have a runner, so the editor knows where to show Run (E-11).
#[tauri::command]
pub async fn code_runners(state: State<'_, AppState>) -> CommandResult<Vec<String>> {
    let vault = state.vault()?;
    Ok(RunSettings::load(&vault).labels())
}
```

### Step 4: checks before starting

[backend/src/features/code/run.rs](../backend/src/features/code/run.rs#L32)

```rust
/// Starts the block's program. Unknown labels are refused before the user is asked anything.
pub fn start(
    vault: &Vault,
    request: &CodeRequest<'_>,
    consent: &dyn Consent,
) -> Result<Program, RunError> {
    let settings = RunSettings::load(vault);
    let runner = settings
        .runner_for(request.label)
        .ok_or_else(|| RunError::UnknownLanguage(request.label.to_string()))?;
    let resolved = resolve(runner)?;
    ask_consent(vault, request.note, consent)?;

    let note_file = request.note.to_fs_path(vault.root());
    let working_folder = note_file.parent().unwrap_or(vault.root());
    Program::start(&resolved, request.code, working_folder, settings.time_limit)
}

// …

fn ask_consent(vault: &Vault, note: &VaultPath, consent: &dyn Consent) -> Result<(), RunError> {
    let trust = RunTrust::load(vault);
    if !trust.warning_accepted {
        if !consent.accept_risk() {
            return Err(RunError::Declined);
        }
        accept_warning(vault)?;
    }

    // The key is read from disk, so the UI can't claim a different note.
    let key = note_key(&vault.read_note(note)?.content);
    if !trust.is_trusted(key.as_deref()) {
        if !consent.trust_note(note) {
            return Err(RunError::Declined);
        }
        if let Some(key) = key {
            trust_note(vault, &key)?;
        }
    }
    Ok(())
}
```

The default runners:

[backend/src/features/code/config.rs](../backend/src/features/code/config.rs#L61)

```rust
/// The runners used when `settings.local.json` lists none (E-14).
pub fn default_runners() -> Vec<Runner> {
    vec![
        Runner::new("Node", &["js", "javascript", "node"], "node", &[], "js"),
        // `-u` sends output as it is printed, not all at once when Python exits.
        Runner::new(
            "Python 3",
            &["python", "py", "python3"],
            "python3",
            &["-u"],
            "py",
        ),
        Runner::new("Shell", &["sh", "shell", "bash"], "/bin/bash", &[], "sh"),
    ]
}
```

The warning is a native dialog shown from Rust, so the UI cannot answer it for you (`consent.rs`).

### Step 5: the program runs

[backend/src/features/code/process/program.rs](../backend/src/features/code/process/program.rs#L72)

```rust
/// Writes `code` to a temp file and starts `runner` on it, in `working_folder` (E-16).
pub(crate) fn start(
    runner: &ResolvedRunner,
    code: &str,
    working_folder: &Path,
    time_limit: Duration,
) -> Result<Self, RunError> {
    let code_file = write_code_file(code, &runner.extension)?;
    let mut child = Command::new(&runner.program)
        .args(&runner.args)
        .arg(code_file.path())
        .current_dir(working_folder)
        .env("PATH", program_path_variable())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        // Its own process group, so one signal reaches every process it starts.
        .process_group(0)
        .spawn()
        .map_err(RunError::io(format!("start {}", runner.name)))?;

    let stopper = Stopper {
        group: Pid::from_child(&child),
        requested: Arc::new(AtomicBool::new(false)),
    };
    let (sender, output) = mpsc::channel();
    if let Some(stdout) = child.stdout.take() {
        read_in_background(stdout, OutputStream::Stdout, sender.clone());
    }
    if let Some(stderr) = child.stderr.take() {
        read_in_background(stderr, OutputStream::Stderr, sender);
    }
    Ok(Self {
        child,
        stopper,
        output,
        time_limit,
        started: Instant::now(),
        _code_file: code_file,
    })
}
```

It runs in the note's folder, with your permissions and **no sandbox**.

### Step 6: watch for the end

[backend/src/features/code/process/program.rs](../backend/src/features/code/process/program.rs#L118)

```rust
/// Streams output to `on_event` until the program ends, is stopped or runs out of
/// time. The last event is always `Finished`.
pub fn wait(mut self, mut on_event: impl FnMut(RunEvent)) -> RunOutcome {
    let mut buffer = OutputBuffer::new(OUTPUT_LIMIT_BYTES);
    let mut last_flush = Instant::now();
    let outcome = loop {
        self.collect_output(&mut buffer);
        if last_flush.elapsed() >= FLUSH_EVERY {
            buffer.flush(&mut on_event);
            last_flush = Instant::now();
        }
        if let Some(outcome) = self.check_end() {
            break outcome;
        }
    };

    // Anything it left running in the background ends with it.
    kill_group(self.stopper.group);
    let _ = self.child.wait();
    self.drain_output(&mut buffer);
    buffer.flush(&mut on_event);

    let millis = u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX);
    on_event(RunEvent::Finished {
        outcome: outcome.clone(),
        millis,
    });
    outcome
}

// …

fn check_end(&mut self) -> Option<RunOutcome> {
    if self.stopper.was_requested() {
        return Some(RunOutcome::Stopped);
    }
    if self.started.elapsed() >= self.time_limit {
        return Some(RunOutcome::TimedOut {
            seconds: self.time_limit.as_secs(),
        });
    }
    match self.child.try_wait() {
        Ok(Some(status)) => Some(RunOutcome::Exited {
            code: status.code(),
        }),
        Ok(None) => None,
        // The program can no longer be watched; treat it as ended.
        Err(_) => Some(RunOutcome::Exited { code: None }),
    }
}
```

It ends when the program exits, you press Stop, or the time limit passes (30 seconds by default).

### Step 7: show the output

[frontend/src/features/editor/utils/runPanel.ts](../frontend/src/features/editor/utils/runPanel.ts#L8)

```ts
export function applyRunEvent(panel: RunPanel, event: RunEvent): RunPanel {
  switch (event.kind) {
    case 'output':
      return { ...panel, segments: [...panel.segments, { stream: event.stream, text: event.text }] };
    case 'truncated':
      return { ...panel, truncatedAt: event.bytes };
    case 'finished':
      return { ...panel, state: { kind: 'finished', outcome: event.outcome, millis: event.millis } };
  }
}
```

The `OutputPanel` widget in `runWidgets.ts` draws this data under the block.

Nothing may run by itself. Keep it that way when you change this code.

## 16. Lists and boards

**On screen:** `/List view` or `/Board view` inside a note.

### Create the data file

[backend/src/features/database/inline.rs](../backend/src/features/database/inline.rs#L16)

```rust
/// Creates `Plan/Board/database.json` for the note `Plan/main.md` ("Board 2" when taken).
/// Returns the folder's name: the note's ```` ```view ```` block holds only that, so
/// renaming or moving the note never breaks the link.
pub fn create_inline_view(
    vault: &Vault,
    note: &VaultPath,
    kind: ViewKind,
) -> Result<String, ViewError> {
    let label = match kind {
        ViewKind::List => "List",
        ViewKind::Board => "Board",
    };
    let folder = vault.create_folder(database_parent(note).as_ref(), label)?;
    let file = folder.join(DATABASE_FILE)?;
    let source = ViewSource::Database { file: file.clone() };
    let mut definition = blank_view(folder.file_name(), kind, source)?;
    definition.id = file.to_string();
    if kind == ViewKind::Board {
        definition.board.group_by = Some(BOARD_PROPERTY.to_string());
        definition.board.columns = BOARD_COLUMNS.map(String::from).to_vec();
        definition
            .property_types
            .insert(BOARD_PROPERTY.to_string(), PropertyType::Select);
    }
    create_database(vault, &file, &definition)?;
    Ok(folder.file_name().to_string())
}
```

The note gets a block labelled `view` that holds the folder's name.

### Put a box where the block is

[frontend/src/features/database/extensions/inlineViews.ts](../frontend/src/features/database/extensions/inlineViews.ts#L31)

```ts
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
```

### Draw React inside the box

A **portal** lets React draw inside an element that CodeMirror made:

[frontend/src/features/database/hooks/useInlineViews.tsx](../frontend/src/features/database/hooks/useInlineViews.tsx#L41)

```tsx
const portals = mounted.map(({ element, folder, key }) =>
  createPortal(<InlineView notePath={notePath} folder={folder} onOpenNote={onOpenNote} renderCardPage={renderCardPage} />, element, String(key)),
);
```

[frontend/src/features/database/components/InlineView.tsx](../frontend/src/features/database/components/InlineView.tsx#L10)

```tsx
/** A list or board shown inside a note, from a ```` ```view ```` block. Its rows live in one `database.json`. */
export function InlineView({ notePath, folder, onOpenNote, renderCardPage }: InlineViewProps) {
  const target = useMemo<ViewTarget>(() => ({ kind: 'database', file: databaseFile(notePath, folder) }), [notePath, folder]);
  const view = useOpenView(target);
  const { data } = view;
  if (data === null) return <p className="m-0 py-4 text-ink-secondary">Loading view…</p>;

  const { definition, content } = data;
  return (
    <section className="flex flex-col min-w-0 py-4 max-h-(--inline-view-max-height)" aria-label={definition.name}>
      <header className="flex items-center gap-1 mb-3">
        <h3 className="flex-1 m-0 truncate text-lg font-semibold tracking-tight">{definition.name}</h3>
        <ViewOptions view={view} data={data} />
      </header>
      {content.type === 'list' ? (
        <ListView view={view} data={data} groups={content.groups} onOpenNote={onOpenNote} renderCardPage={renderCardPage} />
      ) : (
        <BoardView view={view} data={data} columns={content.columns} onOpenNote={onOpenNote} renderCardPage={renderCardPage} />
      )}
    </section>
  );
}
```

### Load and change rows

[frontend/src/features/database/hooks/useOpenView.ts](../frontend/src/features/database/hooks/useOpenView.ts#L20)

```ts
const load = useCallback(() => {
  if (target === null) return;
  const ticket = ++latestLoad.current;
  openView(viewId(target)).then((data) => {
    if (ticket === latestLoad.current) setLoaded({ target, data });
  }, showError);
}, [target, showError]);

// …

const setProperty = useCallback(
  (row: ViewRow, name: string, value: PropertyValue) => {
    showLocally((current) => withRowProperty(current, row, name, value));
    setNoteProperty({ path: row.path, key: name, value, expectedHash: row.hash }).catch(reportAndReload);
  },
  [showLocally, reportAndReload],
);
```

Each row is a note. Changing a cell changes one line of its front matter.

[backend/src/features/database/service.rs](../backend/src/features/database/service.rs#L18)

```rust
/// Loads and runs the view `id` against the index.
pub fn open_view(vault: &Vault, index: &NoteIndex, id: &str) -> Result<ViewData, ViewError> {
    let definition = load_view(vault, id)?;
    Ok(run_view(&definition, &index.notes()?))
}
```

## 17. Search

### Quick open (Cmd+P): titles only, no Rust

[frontend/src/features/search/utils/fuzzy.ts](../frontend/src/features/search/utils/fuzzy.ts#L6)

```ts
/**
 * Matches when every character of `query` appears in `text` in order, ignoring case
 * and spaces. Consecutive characters and word starts score higher.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const wanted = query.toLowerCase().replaceAll(' ', '');
  if (wanted === '') return { score: 0, positions: [] };
  const haystack = text.toLowerCase();

  const positions: number[] = [];
  let score = 0;
  let searchFrom = 0;
  for (const character of wanted) {
    const index = haystack.indexOf(character, searchFrom);
    if (index === -1) return null;

    score += 1;
    const previous = positions.at(-1);
    if (previous !== undefined && index === previous + 1) score += 5;
    if (index === 0 || WORD_BREAKS.has(haystack[index - 1] ?? '')) score += 3;

    positions.push(index);
    searchFrom = index + 1;
  }
  return { score, positions };
}
```

### Search page (Cmd+Shift+F): text inside notes

[frontend/src/features/search/components/SearchPage.tsx](../frontend/src/features/search/components/SearchPage.tsx#L24)

```tsx
async function search(text: string) {
  const ticket = ++latestSearch.current;
  try {
    const found = await searchNotes(text, MAX_RESULTS);
    if (ticket !== latestSearch.current) return;
    setHits(found);
    setSelected(0);
  } catch (cause) {
    showError(cause);
  }
}
```

### Keeping the index current

[backend/src/features/search/indexer.rs](../backend/src/features/search/indexer.rs#L46)

```rust
fn run(vault: &Vault, index: &NoteIndex, requests: &Receiver<()>, app: &AppHandle) {
    while requests.recv().is_ok() {
        while requests.try_recv().is_ok() {}
        let result = index.sync(vault, |progress| {
            let _ = app.emit(INDEX_PROGRESS, progress);
        });
        match result {
            Ok(report) if report.indexed > 0 || report.removed > 0 => {
                let _ = app.emit(INDEX_UPDATED, ());
            }
            Ok(_) => {}
            // The index is a cache; search is just less fresh until the next sync.
            Err(error) => eprintln!("Search index sync failed: {error}"),
        }
    }
}
```

Only changed files are read again:

[backend/src/infrastructure/search_index/index.rs](../backend/src/infrastructure/search_index/index.rs#L62)

```rust
/// Brings the index up to date. Only notes whose time or size changed are read,
/// and only notes whose text changed are indexed again (X-3).
pub fn sync(
    &self,
    vault: &Vault,
    mut on_progress: impl FnMut(IndexProgress),
) -> Result<SyncReport, IndexError> {
    let known = self.known_files()?;
    let mut report = SyncReport::default();
    let mut changed = Vec::new();
    let mut present = HashSet::new();

    let notes = vault.note_paths()?;
    for path in &notes {
        let Some((modified_ms, size)) = file_stat(vault, path) else {
            continue;
        };
        present.insert(path.to_string());
        match known.get(path.as_str()) {
            Some(entry) if entry.modified_ms == modified_ms && entry.size == size => {
                report.unchanged += 1;
            }
            _ => changed.push((path.clone(), modified_ms, size)),
        }
    }

    let total = u32::try_from(changed.len()).unwrap_or(u32::MAX);
    for (batch_number, batch) in changed.chunks(BATCH_SIZE).enumerate() {
        self.write_batch(vault, batch, &known, &mut report)?;
        let done = (batch_number * BATCH_SIZE + batch.len())
            .try_into()
            .unwrap_or(total);
        on_progress(IndexProgress { done, total });
    }

    let gone: Vec<&String> = known
        .keys()
        .filter(|path| !present.contains(*path))
        .collect();
    report.removed = gone.len();
    self.remove(&gone)?;
    Ok(report)
}
```

## 18. How to change things

### Where do I look?

| I want to change… | Start at |
| --- | --- |
| A button or layout | search for the text you see on screen |
| A keyboard shortcut | the command table in `AppShell.tsx` |
| Colors or spacing | `app.css` |
| How text looks in a note | `editor/extensions/` |
| What gets saved to disk | the feature's `service.rs` |
| Data sent between UI and Rust | the Rust struct, then `pnpm test` |

### Why a command can be refused: permissions

Tauri lets the UI call only the commands you allow. Three folders in `backend/` belong to this.

| Folder | What it is | Edit by hand? |
| --- | --- | --- |
| [capabilities/](../backend/capabilities/default.json) | `default.json` lists what the app window may call, such as `allow-note-save` | Rarely. `pnpm sync:commands` updates it |
| `permissions/autogenerated/` | one file per command that defines its `allow-…` name, generated from the list in [build.rs](../backend/build.rs) | No |
| `gen/` | schemas Tauri generates during a build. Git ignores it | No |

A command works only when all of these list it:

```
lib.rs  generate_handler!        the function exists
build.rs  commands(&[…])         Tauri creates "allow-<command>"
capabilities/default.json        the window is allowed to call it
```

`pnpm sync:commands` updates the last two from the first. Keep `capabilities/` and `permissions/`. `gen/` comes back on the next build.

### Add a new Rust command

1. Write it in `backend/src/features/<feature>/commands.rs`.
2. Register it in `lib.rs`.
3. Run `pnpm sync:commands`. Without this, the call fails with a permission error.
4. Run `pnpm test`. It creates the TypeScript types.
5. Add it to `CommandMap` in `frontend/src/shared/ipc/types.ts`.
6. Add a function in the feature's `api.ts`, and call it from a hook.

### Check your work

```sh
pnpm dev     # run the app
pnpm check   # format, tests, types, lint
```

### A good first exercise

Add this line to `SLASH_ITEMS` (section 13):

```ts
{ label: 'Heading 4', glyph: glyph('H4'), text: '#### ', cursor: 5, blankLineBefore: 'never' },
```

Run `pnpm dev`, type `/` in a note and pick it.

## Keep this guide true

The code blocks here are copies. When the code changes, ask your AI agent to update the matching section.
