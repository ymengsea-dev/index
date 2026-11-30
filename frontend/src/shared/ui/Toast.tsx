import { useEffect } from 'react';
import { Icon } from './Icon.tsx';
import { iconButton } from './styles.ts';

/** How long a message stays before it clears itself. */
const SHOW_FOR_MS = 8000;

const toast =
  'fixed bottom-6 left-1/2 z-10 -translate-x-1/2 flex items-start gap-3 w-max max-w-[min(calc(var(--space-14)*8),calc(100vw-var(--space-8)))] py-2 pr-2 pl-4 rounded-lg bg-surface text-ink shadow-(--shadow-popover)';

/**
 * A quiet message at the bottom of the window, for errors the user should see. The icon
 * says it is a problem, so the colour isn't the only sign. It clears itself after a while.
 */
export function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, SHOW_FOR_MS);
    return () => { window.clearTimeout(timer); };
  }, [message, onDismiss]);

  return (
    <div className={toast} role="alert">
      <span className="flex items-center h-(--control-height) text-accent">
        <Icon name="alert" />
      </span>
      <p className="flex-1 m-0 py-1">{message}</p>
      <button type="button" className={iconButton} aria-label="Dismiss" onClick={onDismiss}>
        <Icon name="close" />
      </button>
    </div>
  );
}
