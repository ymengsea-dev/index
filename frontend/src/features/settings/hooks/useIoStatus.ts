import { useEffect, useState } from 'react';

import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { onIoFinished, onIoProgress } from '../api.ts';
import type { IoOutcome, IoProgress } from '../../../shared/ipc/types.ts';
import type { IoStatus } from '../types.ts';

/**
 * Follows imports and exports, wherever they were started: a button, the menu or a drop
 * on the window. The app shell holds it, so the Import & Export page shows the last result.
 */
export function useIoStatus(onImported: () => void): IoStatus {
  const { refreshTree, showError } = useVault();
  const [progress, setProgress] = useState<IoProgress | null>(null);
  const [outcome, setOutcome] = useState<IoOutcome | null>(null);

  useEffect(() => {
    const stopProgress = onIoProgress(setProgress);
    const stopFinished = onIoFinished((finished) => {
      setProgress(null);
      setOutcome(finished);
      if (finished.kind === 'imported') {
        void refreshTree();
        onImported();
      }
      if (finished.kind === 'failed') showError(finished.message);
    });
    return () => {
      for (const stopping of [stopProgress, stopFinished]) {
        void stopping.then((stop) => {
          stop();
        });
      }
    };
  }, [refreshTree, showError, onImported]);

  return { progress, outcome };
}
