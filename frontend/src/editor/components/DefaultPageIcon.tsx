/** The page icon for a note without its own: a sheet with a folded corner, a rust heading and text lines. */
export function DefaultPageIcon() {
  return (
    <svg className="size-full [stroke-linecap:round] [stroke-linejoin:round]" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
      <path
        className="fill-surface stroke-ink-secondary stroke-[1.5]"
        d="M15 8h19l10 10v28a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3Z"
      />
      <path className="fill-paper stroke-ink-secondary stroke-[1.5]" d="M34 8v7a3 3 0 0 0 3 3h7" />
      <path className="fill-none stroke-rust stroke-[2.5]" d="M18.5 23h10" />
      <path className="fill-none stroke-stone stroke-[1.5]" d="M18.5 29.5h19M18.5 34.5h19M18.5 39.5h12" />
    </svg>
  );
}
