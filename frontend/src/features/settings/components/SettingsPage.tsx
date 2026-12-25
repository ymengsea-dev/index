import type { VaultSettings } from '../../../shared/ipc/index.ts';
import { ImportExportPanel } from './ImportExportPanel.tsx';
import type { IoStatus } from '../hooks/useIoStatus.ts';
import { useSettings } from '../../../shared/state/SettingsProvider.tsx';
import { EmptyState, styles } from '../../../shared/components/ui/index.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { AppearanceSettings } from './AppearanceSettings.tsx';
import { ArchiveSettings } from './ArchiveSettings.tsx';
import { GeneralSettings } from './GeneralSettings.tsx';
import { LayoutGroup, TextSettings } from './TextAndLayoutSettings.tsx';
import { SETTINGS_TABS, type SettingsTab } from '../logic/settingsTabs.ts';

// Like `styles.page`, but narrower: rows of label and control read badly at full width.
const settingsPage = 'w-full max-w-(--settings-width) mx-auto pt-2 px-10 pb-8';
// The chosen tab gets an accent underline that sits on the bar's hairline.
const tabButton =
  'h-10 px-0 border-0 bg-transparent text-ink-secondary hover:text-ink aria-selected:text-ink aria-selected:font-medium aria-selected:shadow-[inset_0_-2px_0_var(--accent)] focus-visible:outline-2 focus-visible:outline-focus';

interface SettingsPageProps {
  readonly tab: SettingsTab;
  readonly onTabChange: (tab: SettingsTab) => void;
  /** The import or export under way, for the Import & Export tab. */
  readonly ioStatus: IoStatus;
}

/**
 * Edits the same JSON files the app reads (S-6). A change here is saved to
 * `.vault/settings.json` a moment later, and a hand edit of that file shows up here.
 */
export function SettingsPage({ tab, onTabChange, ioStatus }: SettingsPageProps) {
  const { info } = useVault();
  const { snapshot, updateVaultSettings } = useSettings();

  if (info === null || snapshot === null) {
    return (
      <EmptyState title="Settings" action="vault.open">
        Settings are saved as JSON files in your vault, so open a folder first. You can also edit those files by hand.
      </EmptyState>
    );
  }

  const vault = snapshot.vault;
  const locked = snapshot.readOnly;
  // Each group saves the whole file, with only its own part changed.
  const update = (changes: Partial<VaultSettings>) => {
    updateVaultSettings({ ...vault, ...changes });
  };

  return (
    <section className={settingsPage}>
      <h1 className={styles.pageTitle}>Settings</h1>
      <p className={styles.pageSubtitle}>Saved in .vault/settings.json. Edit that file by hand and this page follows.</p>
      {locked && (
        <p className="mt-0 mx-0 mb-4 py-2 px-3 rounded-md bg-[color-mix(in_srgb,var(--mustard)_14%,var(--paper))] text-[color-mix(in_srgb,var(--mustard),var(--ink)_45%)]">
          These settings come from a newer version of the app, so they can't be changed here.
        </p>
      )}
      <TabBar current={tab} onChange={onTabChange} />

      <div role="tabpanel" aria-label={SETTINGS_TABS.find((item) => item.id === tab)?.title}>
        {tab === 'general' && (
          <GeneralSettings editor={vault.editor} vault={info} locked={locked} onEditorChange={(editor) => { update({ editor }); }} />
        )}
        {tab === 'appearance' && (
          <>
            <AppearanceSettings value={vault.appearance} defaults={snapshot.defaults.appearance} locked={locked} onChange={(appearance) => { update({ appearance }); }} />
            <TextSettings value={vault.fonts} defaults={snapshot.defaults.fonts} locked={locked} onChange={(fonts) => { update({ fonts }); }} />
            <LayoutGroup value={vault.layout} defaults={snapshot.defaults.layout} locked={locked} onChange={(layout) => { update({ layout }); }} />
          </>
        )}
        {tab === 'archive' && (
          <ArchiveSettings value={vault.archive} locked={locked} onChange={(archive) => { update({ archive }); }} />
        )}
        {tab === 'io' && <ImportExportPanel status={ioStatus} />}
      </div>
    </section>
  );
}

function TabBar({ current, onChange }: { current: SettingsTab; onChange: (tab: SettingsTab) => void }) {
  return (
    <div className="flex gap-6 border-b border-rule" role="tablist" aria-label="Settings">
      {SETTINGS_TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          className={tabButton}
          aria-selected={item.id === current}
          onClick={() => { onChange(item.id); }}
        >
          {item.title}
        </button>
      ))}
    </div>
  );
}
