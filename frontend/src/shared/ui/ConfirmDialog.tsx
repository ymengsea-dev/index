import { useEffect, useRef, type ReactNode } from 'react';
import * as styles from './styles.ts';

interface ConfirmDialogProps {
  readonly title: string;
  readonly confirmLabel: string;
  readonly children: ReactNode;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * A modal question. `<dialog>` keeps focus inside it, and Escape cancels.
 * The dialog itself takes the focus, so no button starts selected and Return confirms nothing.
 */
export function ConfirmDialog({ title, confirmLabel, children, onConfirm, onCancel }: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className="w-[calc(var(--space-14)*6)] max-w-full m-auto p-6 outline-0 border border-rule rounded-lg bg-surface text-ink shadow-(--shadow-popover) backdrop:bg-[color-mix(in_srgb,var(--ink)_20%,transparent)]"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="confirm-title" className="m-0 text-md font-medium">
        {title}
      </h2>
      <p className="mt-2 mx-0 mb-6 text-ink-secondary">{children}</p>
      <div className="flex justify-end gap-2">
        <button type="button" className={styles.button} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={styles.primaryButton} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
