import { useId } from 'react';
import { paletteFor, type Scheme, type ThemeChoice } from '../../../shared/lib/look.ts';
import { classNames, Icon } from '../../../shared/components/ui/index.ts';

// The picture takes the ring, not the whole card, so the name stays quiet under it.
const card = 'group/theme flex flex-col gap-2 cursor-pointer peer-disabled:cursor-default peer-disabled:opacity-45';
const picture =
  'relative flex h-(--theme-swatch-height) overflow-hidden border rounded-md transition-shadow motion-reduce:transition-none group-hover/theme:shadow-[0_2px_8px_color-mix(in_srgb,var(--ink)_12%,transparent)] group-[.is-chosen]/theme:shadow-[0_0_0_2px_var(--paper),0_0_0_4px_var(--accent)]';
const nameText = 'px-0.5 text-sm text-ink-secondary truncate group-[.is-chosen]/theme:text-ink group-[.is-chosen]/theme:font-medium';
// Keyboard focus rings the picture, like the chosen ring, a little further out.
const focusRing =
  'peer-focus-visible:[&>span:first-child]:outline-2 peer-focus-visible:[&>span:first-child]:outline-offset-4 peer-focus-visible:[&>span:first-child]:outline-focus';
const badge =
  'absolute top-1 right-1 hidden size-5 items-center justify-center rounded-full bg-accent text-on-accent group-[.is-chosen]/theme:flex [&>svg]:size-3';

interface ThemePickerProps {
  readonly themes: readonly ThemeChoice[];
  readonly value: string;
  /** Which of each theme's palettes to draw: the one the app shows now. */
  readonly scheme: Scheme;
  readonly disabled: boolean;
  readonly onChange: (id: string) => void;
}

/** Each theme as a small picture of the app in its colours. Native radios underneath. */
export function ThemePicker({ themes, value, scheme, disabled, onChange }: ThemePickerProps) {
  const name = useId();
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(var(--theme-swatch-width),1fr))] gap-4 py-3" role="radiogroup" aria-label="Theme">
      {themes.map((theme) => (
        <label key={theme.id} className="flex flex-col">
          <input
            type="radio"
            className="peer sr-only"
            name={name}
            checked={theme.id === value}
            disabled={disabled}
            onChange={() => { onChange(theme.id); }}
          />
          <span className={classNames(card, focusRing, theme.id === value && 'is-chosen')}>
            <ThemePreview theme={theme} scheme={scheme} />
            <span className={nameText}>{theme.name}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

// The colours come from the theme itself, so they are inline styles rather than tokens.
function ThemePreview({ theme, scheme }: { theme: ThemeChoice; scheme: Scheme }) {
  const palette = paletteFor(theme, scheme);
  return (
    <span className={picture} style={{ background: palette.paper, borderColor: palette.rule }} aria-hidden="true">
      <span className="flex w-1/3 flex-col gap-1 p-2 border-r" style={{ background: palette.sidebar, borderColor: palette.rule }}>
        <span className="flex gap-0.5">
          <span className="size-1 rounded-full" style={{ background: palette.inkSecondary }} />
          <span className="size-1 rounded-full" style={{ background: palette.inkSecondary }} />
          <span className="size-1 rounded-full" style={{ background: palette.inkSecondary }} />
        </span>
        <span className="mt-1 w-full h-1 rounded-full" style={{ background: palette.rule }} />
        <span className="w-2/3 h-1 rounded-full" style={{ background: palette.rule }} />
      </span>
      <span className="flex flex-1 flex-col gap-1 p-2">
        <span className="w-2/3 h-1 rounded-full" style={{ background: palette.ink }} />
        <span className="w-full h-1 rounded-full" style={{ background: palette.inkSecondary }} />
        <span className="w-1/2 h-1 rounded-full" style={{ background: palette.inkSecondary }} />
        <span className="mt-auto w-1/2 h-2 rounded-full" style={{ background: palette.accent }} />
      </span>
      <span className={badge}>
        <Icon name="check" />
      </span>
    </span>
  );
}
