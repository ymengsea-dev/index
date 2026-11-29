/** The fence label of a list or board view inside a note. */
export const VIEW_FENCE_LABEL = 'view';

/**
 * The Markdown for a view inside a note. It holds only the name of the database folder next
 * to the note file (`Board` for `Plan/Board/database.json`), so moving the note keeps the link.
 */
export function viewFence(folder: string): string {
  return `\`\`\`${VIEW_FENCE_LABEL}\n${folder}\n\`\`\`\n`;
}

/** The database folder named in a ```` ```view ```` block, or null when it names none. */
export function viewFolderFromCode(code: string): string | null {
  const [firstLine = ''] = code.trim().split('\n');
  const folder = firstLine.trim();
  // One folder name only, so a block can never point outside the note's folder.
  const isPlainName = folder !== '' && !folder.startsWith('.') && !/[/\\]/.test(folder);
  return isPlainName ? folder : null;
}
