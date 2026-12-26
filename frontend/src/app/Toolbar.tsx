import { formatShortcut } from '../shared/utils/shortcut.ts';
import { useCommand } from '../shared/state/registry.tsx';
import * as styles from '../shared/components/ui/styles.ts';
import { classNames } from '../shared/components/ui/styles.ts';
import { Icon } from '../shared/components/ui/Icon.tsx';
import type { CommandId, IconName } from '../shared/types.ts';
import type { ToolbarProps } from './types.ts';

/** Flat header on the paper. Empty space drags the window, as a native toolbar does. */
export function Toolbar({ sidebarOnLeft }: ToolbarProps) {
  return (
    <header
      // The window buttons sit over the content unless the sidebar is open on the left.
      className={classNames(
        'flex flex-none items-center gap-1 h-(--toolbar-height) pr-3',
        sidebarOnLeft ? 'pl-3' : 'pl-(--traffic-light-inset)',
      )}
      data-tauri-drag-region
    >
      <ToolbarButton command="sidebar.toggle" icon="sidebar" />
      <div className="flex-1 self-stretch" data-tauri-drag-region />
    </header>
  );
}

function ToolbarButton({ command, icon }: { command: CommandId; icon: IconName }) {
  const { title, shortcut, enabled, run } = useCommand(command);
  const label = shortcut === undefined ? title : `${title} (${formatShortcut(shortcut)})`;
  return (
    <button type="button" className={styles.iconButton} aria-label={title} title={label} disabled={!enabled} onClick={run}>
      <Icon name={icon} />
    </button>
  );
}
