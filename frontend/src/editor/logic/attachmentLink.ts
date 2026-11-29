/**
 * The Markdown link from a note to a file in the vault, relative to the note's folder,
 * so it still works in other editors. Undoes what `resolveImagePath` reads.
 */
export function relativeLink(notePath: string, targetPath: string): string {
  const from = notePath.split('/').slice(0, -1);
  const to = targetPath.split('/');

  let shared = 0;
  while (shared < from.length && shared < to.length - 1 && from[shared] === to[shared]) shared += 1;

  const ups = from.slice(shared).map(() => '..');
  return encodeURI([...ups, ...to.slice(shared)].join('/'));
}

/** `![name](link)` with the file name, without its extension, as the alt text. */
export function imageMarkdown(notePath: string, imagePath: string): string {
  const fileName = imagePath.split('/').pop() ?? imagePath;
  const alt = fileName.replace(/\.[^.]+$/, '').replace(/[[\]|]/g, '');
  return `![${alt}](${relativeLink(notePath, imagePath)})`;
}
