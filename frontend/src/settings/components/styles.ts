// Class lists the Settings controls share. Every control is the same 28 px field:
// surface fill, hairline border, a faint pressed edge, and the focus ring.

/** Sentence-case group title; the rows under it carry the detail. */
export const groupHeading = 'mt-10 mb-3 mx-0 text-md font-semibold text-ink';

const fieldShape =
  'box-border h-(--control-height) border border-rule rounded-sm bg-surface text-ink [font:inherit] shadow-[inset_0_-1px_0_color-mix(in_srgb,var(--ink)_6%,transparent)] enabled:hover:border-[color-mix(in_srgb,var(--ink)_22%,var(--rule))] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus disabled:opacity-45';

/** A native select with its arrow removed; `SelectField` draws a chevron instead. */
export const select = `${fieldShape} min-w-40 pl-3 pr-8 appearance-none cursor-pointer`;
export const textInput = `${fieldShape} w-48 px-3 placeholder:text-ink-secondary aria-invalid:border-rust`;
/** A small bordered button for actions inside a row, such as Reset or Restore. */
export const rowButton = `${fieldShape} inline-flex items-center gap-2 px-3 text-sm font-medium cursor-pointer`;

/** The accent swatch and hex code, with the native colour picker laid invisibly on top. */
export const colourWell = `${fieldShape} relative inline-flex items-center gap-2 px-3 text-sm tabular-nums uppercase hover:border-[color-mix(in_srgb,var(--ink)_22%,var(--rule))]`;

export const valueLabel = 'min-w-(--space-14) text-right text-ink-secondary text-sm tabular-nums';

/** A native checkbox drawn as an on/off switch, so keyboard and screen readers work as usual. */
export const toggle =
  "relative flex-none w-8 h-5 m-0 rounded-full appearance-none cursor-pointer bg-[color-mix(in_srgb,var(--ink)_18%,transparent)] transition-colors checked:bg-accent disabled:opacity-45 before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-surface before:shadow-[0_1px_2px_color-mix(in_srgb,var(--ink)_25%,transparent)] before:transition-transform before:content-[''] checked:before:translate-x-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none motion-reduce:before:transition-none";

/**
 * A range input with a thin track, filled with the accent up to `--fill` (set inline),
 * and a small paper thumb. WebKit only, as the app runs in WKWebView.
 */
export const slider =
  'w-40 h-1 m-0 rounded-full appearance-none cursor-pointer bg-[linear-gradient(to_right,var(--accent)_var(--fill),color-mix(in_srgb,var(--ink)_14%,transparent)_var(--fill))] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-rule [&::-webkit-slider-thumb]:bg-surface [&::-webkit-slider-thumb]:shadow-[0_1px_3px_color-mix(in_srgb,var(--ink)_25%,transparent)]';

/** The segmented control's tray: a sunken field the same height as the others. */
export const segmentTrack =
  'inline-flex flex-none box-border h-(--control-height) p-0.5 border border-rule rounded-sm bg-[color-mix(in_srgb,var(--ink)_4%,var(--paper))]';
export const segment =
  'flex items-center h-full px-3 rounded-sm text-sm text-ink-secondary cursor-pointer hover:text-ink peer-checked:bg-surface peer-checked:text-ink peer-checked:font-medium peer-checked:shadow-[0_0_0_1px_var(--rule),0_1px_2px_color-mix(in_srgb,var(--ink)_10%,transparent)] peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-disabled:cursor-default peer-disabled:opacity-45';
