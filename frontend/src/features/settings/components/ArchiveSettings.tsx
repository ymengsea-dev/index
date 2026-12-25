import { useCallback, useEffect, useState } from 'react';
import type { ArchiveSettings as ArchiveValues, TrashEntry } from '../../../shared/ipc/index.ts';
import { ConfirmDialog, styles } from '../../../shared/components/ui/index.ts';
import { noteTitle, parentFolder } from '../../../shared/lib/names.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { deleteFromArchive, listArchive, restoreFromArchive } from '../services/settingsService.ts';
import { daysUntilRemoved } from '../logic/settingsTabs.ts';
import { SegmentedControl } from './SegmentedControl.tsx';
import { SettingRow } from './SettingRow.tsx';
import { groupHeading, rowButton } from './styles.ts';

/** Must match `ARCHIVE_KEEP_DAYS` in the backend settings service. */
const KEEP_DAYS_CHOICES = [30, 90].map((days) => ({ value: days, label: `${String(days)} days` }));

interface ArchiveSettingsProps {
  readonly value: ArchiveValues;
  readonly locked: boolean;
  readonly onChange: (value: ArchiveValues) => void;
}

/** How long archived notes are kept, and the archived notes with a Restore button each. */
export function ArchiveSettings({ value, locked, onChange }: ArchiveSettingsProps) {
  return (
    <>
      <h2 className={groupHeading}>Keep</h2>
      <div className={styles.rows}>
        <SettingRow label="Remove archived notes after" detail="Archived notes leave the sidebar, then go for good. Checked each time the vault opens." grouped>
          <SegmentedControl segments={KEEP_DAYS_CHOICES} value={value.keepDays} disabled={locked} onChange={(keepDays) => { onChange({ keepDays }); }} />
        </SettingRow>
      </div>
      <ArchiveList keepDays={value.keepDays} />
    </>
  );
}

/** The archive as last read, with the time it was read, to count the days left. */
interface LoadedArchive {
  readonly entries: readonly TrashEntry[];
  readonly loadedAt: number;
}

function ArchiveList({ keepDays }: { keepDays: number }) {
  const { refreshTree, showError } = useVault();
  const [archive, setArchive] = useState<LoadedArchive | null>(null);
  const [deleting, setDeleting] = useState<TrashEntry | null>(null);

  const loadArchive = useCallback(async () => {
    try {
      const entries = await listArchive();
      setArchive({ entries, loadedAt: Date.now() });
    } catch (cause) {
      showError(cause);
    }
  }, [showError]);

  useEffect(() => {
    let cancelled = false;
    listArchive().then(
      (entries) => {
        if (!cancelled) setArchive({ entries, loadedAt: Date.now() });
      },
      (cause: unknown) => {
        if (!cancelled) showError(cause);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [showError]);

  async function restore(entry: TrashEntry) {
    try {
      await restoreFromArchive(entry.id);
      await Promise.all([loadArchive(), refreshTree()]);
    } catch (cause) {
      showError(cause);
    }
  }

  async function deleteForGood(entry: TrashEntry) {
    setDeleting(null);
    try {
      await deleteFromArchive(entry.id);
      await loadArchive();
    } catch (cause) {
      showError(cause);
    }
  }

  if (archive === null) return null;
  const { entries, loadedAt } = archive;
  return (
    <>
      <h2 className={groupHeading}>Archived notes</h2>
      {entries.length === 0 && <p className="m-0 py-(--row-padding) border-y border-rule text-ink-secondary">Nothing is archived.</p>}
      {entries.length > 0 && (
        <ul className={styles.rows}>
          {entries.map((entry) => (
            <li key={entry.id} className={styles.rowsRow}>
              <div className={styles.rowsMain}>
                <span className={styles.rowsName}>{noteTitle(entry.path)}</span>
                <span className={styles.rowsDetail}>
                  {parentFolder(entry.path) ?? 'Vault root'} · {removalText(daysUntilRemoved(entry.deletedAt, keepDays, loadedAt))}
                </span>
              </div>
              <button type="button" className={rowButton} onClick={() => { void restore(entry); }}>
                Restore
              </button>
              <button type="button" className={rowButton} onClick={() => { setDeleting(entry); }}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      {deleting !== null && (
        <ConfirmDialog
          title={`Delete “${noteTitle(deleting.path)}” for good?`}
          confirmLabel="Delete"
          onConfirm={() => { void deleteForGood(deleting); }}
          onCancel={() => { setDeleting(null); }}
        >
          This can’t be undone.
        </ConfirmDialog>
      )}
    </>
  );
}

function removalText(days: number): string {
  if (days === 0) return 'Removed next time the vault opens';
  return days === 1 ? 'Removed in 1 day' : `Removed in ${String(days)} days`;
}
