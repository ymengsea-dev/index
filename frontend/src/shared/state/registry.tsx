import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { isTextEditingKey, matchesShortcut } from '../utils/shortcut.ts';
import type { CommandId, Command, CommandTable } from '../types.ts';

const CommandContext = createContext<CommandTable | null>(null);

export function CommandProvider({ commands, children }: { commands: CommandTable; children: ReactNode }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // The editor already handled it, such as ⌘↩ running a code block.
      if (event.defaultPrevented) return;
      if (isTextEditingKey(event.key) && isTextField(event.target)) return;
      const match = Object.values(commands).find(
        (command) => command.shortcut !== undefined && matchesShortcut(event, command.shortcut),
      );
      if (match === undefined) return;
      event.preventDefault();
      if (match.enabled) match.run();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [commands]);

  return <CommandContext.Provider value={commands}>{children}</CommandContext.Provider>;
}

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

export function useCommand(id: CommandId): Command {
  const commands = useContext(CommandContext);
  if (commands === null) throw new Error('useCommand must be used inside a CommandProvider');
  return commands[id];
}
