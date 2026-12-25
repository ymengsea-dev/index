import { useEffect } from 'react';

// Fields keep the system menu for Cut, Copy and Paste; the CodeMirror editor is contenteditable.
const EDITABLE = 'input, textarea, [contenteditable="true"]';

/** Stops the web view's own right-click menu (Reload, Inspect Element) outside text fields. */
export function useHideBrowserMenu() {
  useEffect(() => {
    function onContextMenu(event: MouseEvent) {
      const inField = event.target instanceof Element && event.target.closest(EDITABLE) !== null;
      if (!inField) event.preventDefault();
    }
    window.addEventListener('contextmenu', onContextMenu);
    return () => {
      window.removeEventListener('contextmenu', onContextMenu);
    };
  }, []);
}
