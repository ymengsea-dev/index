import { useEffect, useRef, useState } from 'react';
import { styles } from '../../../shared/components/ui/index.ts';
import { PAGE_ICONS } from '../logic/pageHeader.ts';
import { DefaultPageIcon } from './DefaultPageIcon.tsx';

interface PageIconProps {
  /** The emoji from the note's front matter, or null for the default icon. */
  readonly icon: string | null;
  readonly onChange: (icon: string | null) => void;
}

const choice = 'flex items-center justify-center size-8 p-0 border-0 rounded-sm bg-transparent text-lg hover:bg-hover aria-pressed:bg-selected';

/** The note's icon above its title. Click it to pick an emoji; closes on Escape or a click outside. */
export function PageIcon({ icon, onChange }: PageIconProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onMouseDown(event: MouseEvent) {
      if (!(event.target instanceof Node) || root.current?.contains(event.target) !== true) setOpen(false);
    }
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  function pick(next: string | null) {
    setOpen(false);
    onChange(next);
  }

  return (
    <div
      ref={root}
      className="relative inline-flex"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        setOpen(false);
      }}
    >
      <button
        type="button"
        // The glyph sits 12 px inside its box; pull it left so it lines up with the title.
        className="flex items-center justify-center size-14 -ml-3 p-0 border-0 rounded-md bg-transparent text-display leading-none hover:bg-hover"
        aria-label="Change page icon"
        title="Change page icon"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { setOpen((current) => !current); }}
      >
        {icon ?? <DefaultPageIcon />}
      </button>
      {open && (
        <div
          className="absolute z-5 top-[calc(100%+var(--space-1))] left-0 flex flex-col gap-2 p-2 border border-rule rounded-md bg-surface"
          role="dialog"
          aria-label="Page icon"
        >
          <div className="grid grid-cols-8 gap-1">
            {PAGE_ICONS.map((emoji) => (
              <button key={emoji} type="button" className={choice} aria-label={emoji} aria-pressed={emoji === icon} onClick={() => { pick(emoji); }}>
                {emoji}
              </button>
            ))}
          </div>
          <button type="button" className={styles.quietButton} disabled={icon === null} onClick={() => { pick(null); }}>
            Use Default Icon
          </button>
        </div>
      )}
    </div>
  );
}
