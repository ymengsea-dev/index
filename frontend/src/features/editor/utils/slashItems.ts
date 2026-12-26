import type { IconName } from '../../../shared/types.ts';
import type { SlashGlyph, SlashItem, ViewSlashItem } from '../types.ts';

const glyph = (text: string): SlashGlyph => ({ kind: 'text', text });
const icon = (name: IconName): SlashGlyph => ({ kind: 'icon', icon: name });

const TABLE = '| Column 1 | Column 2 |\n| --- | --- |\n|  |  |';
const CODE = '```\n\n```';

export const SLASH_ITEMS: readonly SlashItem[] = [
  { label: 'Text', glyph: icon('textBlock'), text: '', cursor: 0, blankLineBefore: 'never' },
  { label: 'Heading 1', glyph: glyph('H1'), text: '# ', cursor: 2, blankLineBefore: 'never' },
  { label: 'Heading 2', glyph: glyph('H2'), text: '## ', cursor: 3, blankLineBefore: 'never' },
  { label: 'Heading 3', glyph: glyph('H3'), text: '### ', cursor: 4, blankLineBefore: 'never' },
  { label: 'Bulleted list', glyph: icon('bulletList'), text: '- ', cursor: 2, blankLineBefore: 'afterParagraph' },
  { label: 'Numbered list', glyph: icon('numberList'), text: '1. ', cursor: 3, blankLineBefore: 'afterParagraph' },
  { label: 'Task', glyph: icon('taskBox'), text: '- [ ] ', cursor: 6, blankLineBefore: 'never' },
  { label: 'Quote', glyph: icon('quoteBlock'), text: '> ', cursor: 2, blankLineBefore: 'never' },
  { label: 'Code block', glyph: icon('codeBlock'), text: CODE, cursor: 4, blankLineBefore: 'always' },
  { label: 'Table', glyph: icon('table'), text: TABLE, cursor: TABLE.lastIndexOf('\n') + 2, blankLineBefore: 'always' },
  { label: 'Divider', glyph: icon('divider'), text: '---\n', cursor: 4, blankLineBefore: 'always' },
];

export const VIEW_SLASH_ITEMS: readonly ViewSlashItem[] = [
  { label: 'List view', glyph: icon('list'), kind: 'list' },
  { label: 'Board view', glyph: icon('board'), kind: 'board' },
];

/** `/Image`: picks a file, so it needs the app, like the view items. */
export const IMAGE_SLASH_ITEM = { label: 'Image', glyph: icon('image') } as const;
