import { useEffect, useRef } from 'react';
import { onIndexUpdated } from '../services/viewsService.ts';

/** Runs `onUpdate` whenever the index changes, such as after an edit in another app. */
export function useIndexUpdates(onUpdate: () => void) {
  const handler = useRef(onUpdate);
  useEffect(() => {
    handler.current = onUpdate;
  });

  useEffect(() => {
    let stop: (() => void) | undefined;
    let unmounted = false;
    void onIndexUpdated(() => {
      handler.current();
    }).then((unlisten) => {
      if (unmounted) unlisten();
      else stop = unlisten;
    });
    return () => {
      unmounted = true;
      stop?.();
    };
  }, []);
}
