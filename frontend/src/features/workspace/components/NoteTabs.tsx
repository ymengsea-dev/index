import { classNames, Icon, styles } from '../../../shared/components/ui/index.ts';
import { noteTitle } from '../../../shared/lib/names.ts';

const tab =
  'group flex items-center gap-1 min-w-0 max-w-(--sidebar-width) h-(--control-height) pl-3 pr-1 rounded-sm text-sm hover:bg-hover';
// Nested buttons can't sit in a `role="tab"`, so the open tab is marked with aria-current.
const openTab = 'bg-selected font-medium';

interface NoteTabsProps {
  readonly tabs: readonly string[];
  readonly openPath: string | null;
  readonly onSelect: (path: string) => void;
  readonly onClose: (path: string) => void;
}

/** Open notes as tabs under the toolbar. Hidden while only one note is open. */
export function NoteTabs({ tabs, openPath, onSelect, onClose }: NoteTabsProps) {
  if (tabs.length < 2) return null;

  return (
    <nav className="flex flex-none gap-1 px-3 pb-2 overflow-x-auto border-b border-rule" aria-label="Open notes">
      {tabs.map((path) => {
        const title = noteTitle(path);
        const isOpen = path === openPath;
        return (
          <div key={path} className={classNames(tab, isOpen && openTab)}>
            <button
              type="button"
              className="min-w-0 p-0 border-0 bg-transparent text-left truncate [font:inherit]"
              title={path}
              aria-current={isOpen ? 'page' : undefined}
              onClick={() => { onSelect(path); }}
              onAuxClick={(event) => {
                // A middle click closes the tab, as in a browser.
                if (event.button === 1) onClose(path);
              }}
            >
              {title}
            </button>
            <button
              type="button"
              className={classNames(`${styles.iconButtonShape} size-5`, !isOpen && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
              aria-label={`Close ${title}`}
              onClick={() => { onClose(path); }}
            >
              <Icon name="close" />
            </button>
          </div>
        );
      })}
    </nav>
  );
}
