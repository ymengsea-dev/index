# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Needs Rust >= 1.90, Node >= 22.16 and pnpm (pinned in `package.json`). Use pnpm only.

```sh
pnpm install
pnpm dev          # tauri dev: esbuild serves the UI on :1420, Rust rebuilds on change
pnpm build        # tauri build: release .app and .dmg in target/release/bundle/
pnpm test         # cargo test --workspace (regenerates TS bindings)
pnpm typecheck    # tsc over frontend/src
pnpm lint         # ESLint, then clippy with -D warnings
pnpm fmt          # cargo fmt --all
pnpm check        # fmt check + test + typecheck + lint
pnpm gen:types    # only regenerate TS bindings from Rust
pnpm bench        # search speed test on 10,000 generated notes (X-7)
pnpm sync:commands  # update build.rs and the capability file from main.rs

# One test
cargo test -p app notes_are_not_internal

# Network ban (cargo-deny is not installed by default)
cargo install --locked cargo-deny && cargo deny check bans
```

## Tooling constraints

- Do not add Vite, Vitest, Vue, Rspack/Rsbuild, Rolldown or other Chinese-origin tooling (owner's requirement). The UI bundler is esbuild (`scripts/build.mjs`), styles are built by the Tailwind v4 CLI from the same script (no PostCSS), and the UI is React. Tauri's templates assume Vite. Do not run `create-tauri-app` or copy its Vite config.
- TypeScript is pinned to `~6.0` because `typescript-eslint` does not support 7.x yet.
- `rust-version` is 1.90. Resolver v3 picks crate versions that fit it, so raise it when a dependency needs a newer Rust.
- `tauri-specta` is still a release candidate for Tauri 2, so IPC types are generated with `ts-rs`. `#[ts(export)]` types are written to `frontend/src/shared/ipc/bindings/` (set in `.cargo/config.toml`) whenever `cargo test` runs. Commit the generated files.

## Layout

**Backend** (`backend/`, one crate named `app`):

- `src/lib.rs` builds the Tauri app and registers commands; `main.rs` only calls `app::run()`. `state.rs` holds the open vault and watcher.
- `src/features/<feature>/`: everything one feature does. `commands.rs` holds its Tauri commands (thin, returning `CommandResult<T>`); `service.rs` its main logic; other files one topic each.
  - `workspace` (open vault, tree), `note`, `attachment`, `database` (list and board views; `query/`, `storage/`), `book`, `search` (with the background indexer), `settings`, `transfer` (import and export; `import/`, `export/`), `code` (running code blocks; `process/`), `lifecycle` (app info, quitting).
- `src/infrastructure/`: technical code with no Tauri. `filesystem/` (`VaultPath`, `VaultWriter`, hashes, watcher, JSON files), `search_index/` (the SQLite cache).
- `src/shared/`: the command error type, event names, `run_in_background`.
- `tests/` and `examples/bench.rs` use the crate as `app::…`.
- Import paths name the file that defines the item (`crate::features::note::keys::ensure_key`); `mod.rs` files only declare modules.

**Frontend** (`frontend/src/`):

- `main.tsx`, `app.css`, `app/` (`AppShell`, section pages, toolbar).
- `features/<feature>/` with a folder for each layer it needs:

| Folder | Holds |
| --- | --- |
| `components/` | React components (sub-folders by part are fine) |
| `hooks/` | `use*` files: what happens when the user acts |
| `state/` | Context providers |
| `services/` | `<name>Service.ts`: the only files that call Rust, one plain function per command or event |
| `logic/` | Pure functions: no React, services, hooks or components |
| `extensions/` | CodeMirror code |
| `index.ts` | What other features may import |

- Features: `workspace` (sidebar, tabs, open note, adopt), `notes`, `editor` (CodeMirror: `extensions/core`, `table`, `image`, `code`, `slash`, `format`), `database`, `books` (also `lib/pdf.ts`), `search`, `settings` (with import and export).
- Calls go one way: components → hooks → services → Rust.
- Import another feature only through its `index.ts` (enforced). `editor` and `database/extensions/` are imported directly.
- `shared/`: `components/ui`, `state`, `services`, `lib`, `ipc` (typed calls and generated `bindings/`).
- The UI has no tests (owner's choice). Don't add test files unless asked.

**Notes for both:**

- The window uses `titleBarStyle: Overlay`, so the top 52 px of the sidebar and toolbar is a `data-tauri-drag-region` and must stay clear.
- Board and sidebar drag use pointer events: Tauri can intercept HTML drag and drop.
- CodeMirror holds only the note body; front matter is kept beside it and joined back on save.
- What Markdown can't hold for a table is JSON in a `<!-- table {…} -->` line above it.
- `database` never imports `notes`: the notes feature passes `renderCardPage`.
- A database's cards are notes right in its folder, hidden from the sidebar but indexed.
- Workspace lints forbid `unsafe` and deny `unwrap_used`, `expect_used` and `panic`. Tests may use them.
- Saving text that equals the file writes nothing. The first real editor save adds a `key`; `set_note_property` never does.

### UI style

Warm editorial look: warm paper and ink neutrals, muted data colours, one accent (rust) action per view, hairline rules instead of cards, and a flat toolbar on the paper. Use **one font family only** (`--font`, the system font). Build hierarchy from size and weight (`--text-*`, `--weight-*`), never from a second typeface. Use `tabular-nums` for numbers. Every colour, size and space comes from a token in `frontend/src/app.css`, and every colour token has a dark-mode value.

Styling uses Tailwind utility classes in `className`; `frontend/src/app.css` is the only stylesheet. It holds the tokens on `:root` (plain CSS variables, also read by the CodeMirror theme in `features/editor/extensions/core/theme.ts`), maps them to Tailwind names in `@theme` (`bg-paper`, `text-ink-secondary`, `text-sm`, `font-medium`, `rounded-md`), and removes Tailwind's default scales, so a utility exists only for a token. The spacing scale is the 4 px grid (`p-4` is `--space-4`). Layout sizes use the variable syntax, such as `w-(--sidebar-width)`. Preflight is left out: styles build on browser defaults. When a class list repeats, put it in a `styles.ts` constant rather than `@apply`, and never put two utilities for the same property in one list. CodeMirror's own elements are styled in `theme.ts`, not with classes.

### Adding a command

1. Write the `#[tauri::command]` in `backend/src/features/<feature>/commands.rs` and register it in `generate_handler!` in `lib.rs`. Argument and return types derive `Serialize`/`Deserialize` and `TS` with `#[ts(export)]`.
2. Run `pnpm sync:commands`. It updates `build.rs` and `capabilities/default.json` from `lib.rs`; without it the call fails with a permission error.
3. Run `pnpm test` to regenerate the TypeScript bindings, then add the command to `CommandMap` in `frontend/src/shared/ipc/index.ts`.
4. Add a plain function to the feature's `services/`. Hooks and components call it, never `invoke` or `listen`.

## Specs

The specs are the source of truth. Read them before implementing anything:

- `docs/Features detail.md`: features 1 to 10, with requirement IDs (`V-`, `S-`, `E-`, `X-`, `L-`, `B-`, `R-`, `IO-`, `U-`, `SY-`), priorities and "done when" tests.
- `docs/Architecture.md`: crate layout, vault layout on disk, example files, index tables, data flow and the sync decision table.
- `docs/Milestones.md`: build order as tasks `T-00`…`T-44`. When asked to build a task, check its **Needs first** tasks are ticked, build only its steps, make every "Check it works" item pass, then tick its box in the checklist once `pnpm check` passes.

Cite requirement IDs in commits and PRs. **P0** = required for v1, **P1** = in v1 if time allows, **P2** = after v1. Don't build P2 items unless asked.

## Code style

Write code that a junior engineer or an intern can read, change and maintain without help.

- **Readable over short.** Choose clear, beginner-friendly code over clever or compressed code. Use descriptive names, small steps and plain control flow. Name a value instead of nesting calls, and use an early return instead of a deep `if`. Avoid one-liners that pack in several ideas, chained ternaries, and macro or type tricks.
- **Well structured.** One file, one topic. One function, one job. Group code by feature, keep related code together, and keep public APIs small. Follow the existing folder layout. Don't add new top-level patterns.
- **Short comments.** A comment is a dev note of one to three lines, never a paragraph that retells the code. Explain *why* (a constraint, a spec ID, a gotcha), not *what*: the names already say what. Doc comments on public items are one or two lines.
- **Software design principles:**
  - Single responsibility, and separation of concerns.
  - KISS: the simplest design that meets the spec.
  - YAGNI: build only what the current requirement needs.
  - DRY: remove repetition once the same logic appears three times, not before.
  - Composition over inheritance.
  - Depend on traits or interfaces at boundaries (file system, clock, network), so tests can use fakes.
  - Make invalid states unrepresentable with types: enums and newtypes in Rust, unions in TypeScript.
  - Fail loudly with typed errors instead of hiding problems.

## What is being built

A local-first notes app for macOS for one person. It uses Tauri 2, a Rust core and a React + TypeScript UI. Notes are plain Markdown files with YAML front matter, stored in a folder the user picks (the "vault"). Every feature works offline except optional Google Drive sync.

## Architecture rules that span multiple files

- **The vault folder is the only source of truth.** The SQLite index (`.vault/index/index.db`), the sync manifest and all UI state are disposable caches that can be rebuilt from the files.
- **Notes are identified by front matter `key` (a ULID), not by path.** The index, board card order and sync matching all use the key, so renames and moves keep identity.
- **Every note write goes through `VaultWriter`** (`infrastructure/filesystem`): temp file, flush, rename. No other code writes note files. The writer records the hash it wrote so the file watcher ignores the app's own writes. Never overwrite a file without checking its hash. Deletes archive to `.vault/trash`, purged after `archive.keepDays`.
- **Preserve what you don't own.** Front matter edits rewrite only the changed line and keep other keys, their order and the body. JSON files keep unknown keys. An untouched note must round-trip byte for byte.
- **Code dependencies point one way:** `features` → `infrastructure` → nothing. `infrastructure` uses no Tauri. Only the future `vault-sync-gdrive` crate may use an HTTP client (`deny.toml`).
- **The file system, Google, the clock and the Keychain sit behind traits** so tests can fake them. The sync engine talks only to the `RemoteStore` trait and is tested against an in-memory fake that simulates two devices.
- **The UI calls the core only through typed Tauri commands and events.** IPC types are generated from Rust. The UI knows nothing about disk layout, and never uses the network: the CSP allows only `ipc:`, and ESLint bans `fetch`, `XMLHttpRequest`, `WebSocket` and `EventSource`.
- **Least privilege:** capabilities grant only the commands and plugins in use, and file-system access covers only the vault folder. Never widen the CSP or a capability to make a feature work.
- **UI features are vertical slices** (see "Frontend"), with `sync` to come.
- **Every user action is a command in one registry** (`shared/commands`), called by id from menus, shortcuts, the palette and buttons. A button without a registered command fails review.
- **Synced vs device-only:** `.vault/settings.json`, views, themes, snippets and `reader.json` sync. `.vault/settings.local.json` (window state, code runners), trash, the index, `.vault/cache/` and the manifest never sync. App-level settings are in `app.json` in the macOS app-support folder.
- **Every stored format has a `schemaVersion`.** Migrations only go forward, run on a backup copy and need a fixture per version. A file from a newer version opens read-only.

## Code-running safety (`features/code`)

Code blocks run with the user's rights and no sandbox. Only `features/code/commands.rs` may call `run::start`: nothing enforces this now, so check it in review. Runs start only when the user presses Run or Cmd+Enter. Nothing may run on open, paste, sync or import, and a test must check this. The UI may start programs only through one Rust command that accepts only the runners listed in `settings.local.json`. Do not add the Tauri shell plugin. Notes that arrive by sync or import must be trusted once before their blocks can run. Each run has a time limit (30 s by default) that kills the process tree.

## Conventions enforced in review and CI

- Rust: no `unwrap()`, `expect()` or `panic!` outside tests. Use one typed error enum per area, and never panic on user data.
- TypeScript: `strict`, no `any`. UI feature boundaries are enforced with `no-restricted-imports` in `eslint.config.js` (see "Frontend folders").
- Styling: no hard-coded colour, spacing or font, only token utilities on the 4 px spacing grid. Arbitrary values (`[...]`) only wrap tokens, such as `bg-[color-mix(in_srgb,var(--rust)_12%,var(--paper))]`. Colour never carries meaning alone, and components need `axe` checks.
- Functions run about 40 lines and files about 300. Going over needs a reason.
- Slow work (scanning, indexing, import, sync, code runs) runs on background threads, can be cancelled and reports progress. Command handlers never block: use `async` commands or `tauri::async_runtime::spawn_blocking`. Lists over about 200 rows are virtualized.
- Text input and search must handle no-space scripts (Khmer, Chinese, Japanese, Thai). The FTS5 index uses a trigram tokenizer.
- No telemetry. Drive scope is `drive.file`, and OAuth tokens live only in the macOS Keychain.
- A stored-format change needs a schema bump and a migration.
