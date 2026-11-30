import { Tag, tags } from '@lezer/highlight';
import type { DelimiterType, MarkdownConfig } from '@lezer/markdown';

/** The highlight style's tag, so the theme can colour `==text==`. */
export const highlightTag = Tag.define();

const PUNCTUATION = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~\xA1‐-‧]/;
const EQUALS = 61;
const delimiter: DelimiterType = { resolve: 'Highlight', mark: 'HighlightMark' };

/**
 * `==text==` as highlighted text, as Obsidian writes it. Markdown has no highlight, so
 * this follows the same rules as `~~strikethrough~~` (the lezer GFM extension).
 */
export const highlightSyntax: MarkdownConfig = {
  defineNodes: [
    { name: 'Highlight', style: { 'Highlight/...': highlightTag } },
    { name: 'HighlightMark', style: tags.processingInstruction },
  ],
  parseInline: [
    {
      name: 'Highlight',
      parse(cx, next, pos) {
        if (next !== EQUALS || cx.char(pos + 1) !== EQUALS || cx.char(pos + 2) === EQUALS) return -1;
        const before = cx.slice(pos - 1, pos);
        const after = cx.slice(pos + 2, pos + 3);
        const spaceBefore = /\s|^$/.test(before);
        const spaceAfter = /\s|^$/.test(after);
        const punctuationBefore = PUNCTUATION.test(before);
        const punctuationAfter = PUNCTUATION.test(after);
        const canOpen = !spaceAfter && (!punctuationAfter || spaceBefore || punctuationBefore);
        const canClose = !spaceBefore && (!punctuationBefore || spaceAfter || punctuationAfter);
        return cx.addDelimiter(delimiter, pos, pos + 2, canOpen, canClose);
      },
      after: 'Emphasis',
    },
  ],
};
