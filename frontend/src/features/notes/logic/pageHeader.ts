/** New notes are named "Untitled", "Untitled 2", … (`create_note` in the backend note service). */
const UNTITLED_NAME = /^Untitled( \d+)?$/;

/** A title the app made up, shown as an empty title with a placeholder instead. */
export function isUntitled(title: string): boolean {
  return UNTITLED_NAME.test(title);
}

/** The front matter key that holds a note's page icon. */
export const ICON_KEY = 'icon';

/** The icons the picker offers. Each is one emoji, a plain YAML scalar. */
export const PAGE_ICONS: readonly string[] = [
  '📄', '📝', '📘', '📗', '📕', '📙', '📚', '🗂️',
  '📌', '📎', '🔖', '🏷️', '✅', '☑️', '⭐', '✨',
  '💡', '🔥', '🎯', '🚀', '🧭', '🗺️', '🧪', '🛠️',
  '💻', '🧠', '💬', '📣', '📅', '⏰', '📈', '💰',
  '🏠', '🌱', '🌿', '🍀', '🌞', '🌙', '☕', '🍳',
  '🎨', '🎵', '📷', '✈️', '🏃', '❤️', '🙂', '🐾',
];
