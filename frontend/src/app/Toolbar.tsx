import { formatShortcut } from '../shared/lib/shortcut.ts';
import { useCommand, type CommandId } from '../shared/state/registry.tsx';
import { classNames, Icon, styles, type IconName } from '../shared/components/ui/index.ts';

interface ToolbarProps {
  readonly sidebarOnLeft: boolean;
}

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
