import { useEffect, useRef } from 'react';

interface RenameFieldProps {
  readonly initialName: string;
  /** The new name, or null when nothing changed or the user pressed Escape. */
  readonly onDone: (newName: string | null) => void;
}

/** Renames a note in place in the sidebar. Return or leaving the field saves; Escape cancels. */
export function RenameField({ initialName, onDone }: RenameFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  // Return and Escape both blur the field; this stops blur from finishing a second time.
  const finished = useRef(false);

  useEffect(() => {
    input.current?.select();
  }, []);

  function finish(newName: string | null) {
    if (finished.current) return;
    finished.current = true;
    const trimmed = newName?.trim() ?? '';
    onDone(trimmed === '' || trimmed === initialName ? null : trimmed);
  }

  return (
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
  );
}
