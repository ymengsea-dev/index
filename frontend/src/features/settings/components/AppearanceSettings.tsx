import type { AppearanceSettings as Appearance, Density, ThemeMode } from '../../../shared/ipc/index.ts';
import { AA_TEXT, contrastRatio } from '../../../shared/lib/contrast.ts';
import { paletteFor, resolveScheme, withAccent } from '../../../shared/lib/look.ts';
import { useAppearance } from '../../../shared/state/AppearanceProvider.tsx';
import { styles } from '../../../shared/components/ui/index.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { exportThemeFile, importThemeFile } from '../services/settingsService.ts';
import { SegmentedControl, type Segment } from './SegmentedControl.tsx';
import { GroupHeading, SettingRow } from './SettingRow.tsx';
import { colourWell, rowButton } from './styles.ts';
import { ThemePicker } from './ThemePicker.tsx';

const MODES: readonly Segment<ThemeMode>[] = [
  { value: 'system', label: 'Match macOS' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const DENSITIES: readonly Segment<Density>[] = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
];

interface AppearanceSettingsProps {
  readonly value: Appearance;
  readonly defaults: Appearance;
  readonly locked: boolean;
  readonly onChange: (value: Appearance) => void;
}

/** Theme, light or dark, accent and density (U-1, U-3, U-4). */
export function AppearanceSettings({ value, defaults, locked, onChange }: AppearanceSettingsProps) {
  const { themes, reloadThemes } = useAppearance();
  const { showError } = useVault();
  const theme = themes.find((choice) => choice.id === value.colors);
  const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const scheme = resolveScheme(value.theme, systemIsDark);
  const palette = withAccent(paletteFor(theme, scheme), value.accent);
  const accentContrast = contrastRatio(palette.accent, palette.paper);

  async function importTheme() {
    try {
      const imported = await importThemeFile();
      if (imported === null) return;
      await reloadThemes();
      onChange({ ...value, colors: imported.id });
    } catch (cause) {
      showError(cause);
    }
  }

  function exportTheme() {
    if (theme === undefined) return;
    const accent = value.accent;
    const file = accent === null
      ? { name: theme.name, light: theme.light, dark: theme.dark }
      : { name: `${theme.name} Custom`, light: { ...theme.light, accent }, dark: { ...theme.dark, accent } };
    exportThemeFile(file).catch(showError);
  }

  return (
    <>
      <GroupHeading title="Theme" canReset={!locked && !sameAppearance(value, defaults)} onReset={() => { onChange(defaults); }} />
      <ThemePicker themes={themes} value={value.colors} scheme={scheme} disabled={locked} onChange={(colors) => { onChange({ ...value, colors }); }} />
      <div className="flex gap-2 pt-1 pb-4">
        <button type="button" className={rowButton} disabled={locked} onClick={() => { void importTheme(); }}>
          Import Theme…
        </button>
        <button type="button" className={rowButton} disabled={theme === undefined} onClick={exportTheme}>
          Export Theme…
        </button>
      </div>
      <div className={styles.rows}>
        <SettingRow label="Light or dark" detail="Match macOS follows the system setting as it changes." grouped>
          <SegmentedControl segments={MODES} value={value.theme} disabled={locked} onChange={(theme) => { onChange({ ...value, theme }); }} />
        </SettingRow>
        <SettingRow label="Accent colour" detail={accentDetail(value.accent, accentContrast)} grouped>
          <span className="flex items-center gap-2">
            {value.accent !== null && (
              <button type="button" className={rowButton} disabled={locked} onClick={() => { onChange({ ...value, accent: null }); }}>
                Use Theme Accent
              </button>
            )}
            <AccentWell colour={palette.accent} disabled={locked} onChange={(accent) => { onChange({ ...value, accent }); }} />
          </span>
        </SettingRow>
        <SettingRow label="Density" detail="Compact fits more rows on the screen." grouped>
          <SegmentedControl segments={DENSITIES} value={value.density} disabled={locked} onChange={(density) => { onChange({ ...value, density }); }} />
        </SettingRow>
      </div>
    </>
  );
}

/** The accent as a swatch and its hex code. The native colour picker sits invisibly on top. */
function AccentWell({ colour, disabled, onChange }: { colour: string; disabled: boolean; onChange: (colour: string) => void }) {
  return (
    <span className={colourWell}>
      {/* The swatch shows the user's own colour, so it is an inline style rather than a token. */}
      <span className="size-4 rounded-full border border-rule" style={{ background: colour }} aria-hidden="true" />
      {colour}
      <input
        type="color"
        className="absolute inset-0 size-full m-0 p-0 border-0 opacity-0 cursor-pointer"
        disabled={disabled}
        value={colour}
        aria-label="Accent colour"
        onChange={(event) => { onChange(event.target.value); }}
      />
    </span>
  );
}

// The ratio is in the words, so the warning never depends on colour alone.
function accentDetail(accent: string | null, ratio: number): string {
  const base = accent === null ? "The theme's own accent." : 'Your own accent. Text on it switches to whichever colour reads best.';
  if (ratio >= AA_TEXT) return base;
  return `${base} As text on the page it is hard to read (${ratio.toFixed(1)}:1; AA needs ${String(AA_TEXT)}:1).`;
}

function sameAppearance(a: Appearance, b: Appearance): boolean {
  return a.theme === b.theme && a.colors === b.colors && a.accent === b.accent && a.density === b.density;
}
