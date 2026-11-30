/** A note's text cut into its YAML front matter (with both fences) and the body after it. */
export interface NoteParts {
  readonly frontMatter: string;
  readonly body: string;
}

const OPENING_FENCE = /^---\s*$/;
const CLOSING_FENCE = /^(---|\.\.\.)\s*$/;

/** Front matter is only a block at the very top that closes; anything else is all body. */
export function splitFrontMatter(text: string): NoteParts {
  const lines = text.split('\n');
  if (lines.length < 2 || !OPENING_FENCE.test(lines[0] ?? '')) return { frontMatter: '', body: text };

  let offset = (lines[0] ?? '').length + 1;
  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const lineEnd = Math.min(offset + line.length + 1, text.length);
    if (CLOSING_FENCE.test(line)) {
      return { frontMatter: text.slice(0, lineEnd), body: text.slice(lineEnd) };
    }
    offset = lineEnd;
  }
  return { frontMatter: '', body: text };
}

/** The plain value of a top-level `key: value` line, without quotes, or null. */
export function readFrontMatterValue(frontMatter: string, key: string): string | null {
  const line = innerLines(frontMatter).find((candidate) => lineKey(candidate) === key);
  if (line === undefined) return null;
  const unquoted = unquote(line.slice(key.length + 1).trim());
  return unquoted === '' ? null : unquoted;
}

/** The items of a top-level list written as `key:` then `  - item` lines; empty when absent. */
export function readFrontMatterList(frontMatter: string, key: string): string[] {
  const lines = innerLines(frontMatter);
  const start = lines.findIndex((line) => lineKey(line) === key);
  if (start < 0) return [];
  const items: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const item = /^\s+-\s?(.*)$/.exec(line);
    if (item === null) break;
    items.push(unquote((item[1] ?? '').trim()));
  }
  return items;
}

/** Sets or removes (no items) a top-level list, rewriting only its own lines. */
export function setFrontMatterList(frontMatter: string, key: string, items: readonly string[]): string {
  const newLines = items.length === 0 ? [] : [`${key}:`, ...items.map((item) => `  - ${yamlText(item)}`)];
  if (frontMatter === '') return newLines.length === 0 ? '' : `---\n${newLines.join('\n')}\n---\n`;

  const lines = frontMatter.split('\n');
  const closing = lines.findIndex((line, index) => index > 0 && CLOSING_FENCE.test(line));
  const start = lines.findIndex((line, index) => index > 0 && index < closing && lineKey(line) === key);
  if (start < 0) {
    lines.splice(closing, 0, ...newLines);
    return lines.join('\n');
  }
  // The key's own value lines are the indented ones right after it.
  let end = start + 1;
  while (end < closing && /^\s/.test(lines[end] ?? '')) end += 1;
  lines.splice(start, end - start, ...newLines);
  return lines.join('\n');
}

/** Text as a YAML scalar: plain when that reads back the same, else double-quoted (JSON is valid YAML). */
export function yamlText(text: string): string {
  const plain = /^[\p{L}\p{N}][^:#"'\n]*$/u.test(text) && text.trim() === text;
  return plain ? text : JSON.stringify(text);
}

function unquote(value: string): string {
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // Not JSON-style escapes: fall through and strip the quotes only.
    }
  }
  return value.replace(/^(["'])(.*)\1$/, '$2');
}

/**
 * Sets or removes (`null`) one top-level key, changing only its line (V-3).
 * `value` must be a plain YAML scalar, such as an emoji.
 */
export function setFrontMatterValue(frontMatter: string, key: string, value: string | null): string {
  const newLine = value === null ? null : `${key}: ${value}`;
  if (frontMatter === '') return newLine === null ? '' : `---\n${newLine}\n---\n`;

  const lines = frontMatter.split('\n');
  const closing = lines.findIndex((line, index) => index > 0 && CLOSING_FENCE.test(line));
  const existing = lines.findIndex((line, index) => index > 0 && index < closing && lineKey(line) === key);

  if (existing >= 0 && newLine === null) lines.splice(existing, 1);
  if (existing >= 0 && newLine !== null) lines[existing] = newLine;
  if (existing < 0 && newLine !== null) lines.splice(closing, 0, newLine);
  return lines.join('\n');
}

function innerLines(frontMatter: string): string[] {
  const lines = frontMatter.split('\n');
  const closing = lines.findIndex((line, index) => index > 0 && CLOSING_FENCE.test(line));
  return closing < 0 ? [] : lines.slice(1, closing);
}

/** The key of a top-level `key: value` line; indented lines belong to another key. */
function lineKey(line: string): string | null {
  const match = /^([A-Za-z0-9_-]+):(\s|$)/.exec(line);
  return match?.[1] ?? null;
}
