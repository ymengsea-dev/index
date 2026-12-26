import { Channel, convertFileSrc, invoke as tauriInvoke } from '@tauri-apps/api/core';
import { listen as tauriListen, type UnlistenFn } from '@tauri-apps/api/event';
import type { CommandError } from './bindings/CommandError.ts';
import type { CommandMap, CommandId, EventMap } from './types.ts';

/** Calls a Rust command. Only `api.ts` files use this, never `@tauri-apps/api` directly. */
export function invoke<K extends CommandId>(id: K, args: CommandMap[K]['args']): Promise<CommandMap[K]['result']> {
  return tauriInvoke<CommandMap[K]['result']>(id, args);
}

/** A stream of messages from one command call, such as a code run's output. Arrives in order. */
export function createChannel<T>(onMessage: (message: T) => void): Channel<T> {
  const channel = new Channel<T>();
  channel.onmessage = onMessage;
  return channel;
}

/** Listens to a Rust event. Call the returned function to stop listening. */
export function listen<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): Promise<UnlistenFn> {
  return tauriListen<EventMap[K]>(event, (message) => {
    handler(message.payload);
  });
}

/** A URL the webview can load for a file inside the open vault, such as an image. */
export function assetUrl(absolutePath: string): string {
  return convertFileSrc(absolutePath);
}

export function isCommandError(error: unknown): error is CommandError {
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error;
}

/** A message that is safe to show the user, whatever was thrown. */
export function errorMessage(error: unknown): string {
  if (isCommandError(error)) return error.message;
  if (typeof error === 'string') return error;
  return 'Something went wrong. Please try again.';
}
