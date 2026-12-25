import { useEffect, useState } from 'react';
import type { EditorSettings, VaultInfo } from '../../../shared/ipc/index.ts';
import { useCommand } from '../../../shared/state/registry.tsx';
import { styles } from '../../../shared/components/ui/index.ts';
import { getAppInfo } from '../services/settingsService.ts';
import { SelectField, SettingRow } from './SettingRow.tsx';
import { groupHeading as heading, rowButton, toggle } from './styles.ts';

const AUTOSAVE_CHOICES_MS = [500, 800, 1500, 3000];

interface GeneralSettingsProps {
  readonly editor: EditorSettings;
  readonly vault: VaultInfo;
  readonly locked: boolean;
  readonly onEditorChange: (editor: EditorSettings) => void;
}

/** The editor, the open vault and the app version. */
export function GeneralSettings({ editor, vault, locked, onEditorChange }: GeneralSettingsProps) {
  const choices = AUTOSAVE_CHOICES_MS.includes(editor.autosaveMs)
    ? AUTOSAVE_CHOICES_MS
    : [...AUTOSAVE_CHOICES_MS, editor.autosaveMs].sort((a, b) => a - b);

  return (
    <>
      <h2 className={heading}>Editor</h2>
      <div className={styles.rows}>
        <SettingRow label="Save after a pause of" detail="Notes also save when you click away.">
          <SelectField
            disabled={locked}
            value={editor.autosaveMs}
            onChange={(event) => {
              onEditorChange({ ...editor, autosaveMs: Number(event.target.value) });
            }}
          >
            {choices.map((ms) => (
              <option key={ms} value={ms}>
                {formatSeconds(ms)}
              </option>
            ))}
          </SelectField>
        </SettingRow>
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
      </div>

      <h2 className={heading}>Vault</h2>
      <div className={styles.rows}>
        <SettingRow label={vault.name} detail={vault.root} grouped>
          <OpenOtherFolderButton />
        </SettingRow>
      </div>

      <AppVersion />
    </>
  );
}

function OpenOtherFolderButton() {
  const { run } = useCommand('vault.open');
  return (
    <button type="button" className={rowButton} onClick={run}>
      Open Another Folder…
    </button>
  );
}

function AppVersion() {
  const [version, setVersion] = useState('');

  useEffect(() => {
    getAppInfo().then(
      (info) => {
        setVersion(info.version);
      },
      () => {
        setVersion('unknown');
      },
    );
  }, []);

  return <p className="mt-10 mx-0 mb-0 text-ink-secondary text-xs tabular-nums">Index {version}</p>;
}

function formatSeconds(ms: number): string {
  const seconds = ms / 1000;
  return seconds === 1 ? '1 second' : `${String(seconds)} seconds`;
}
