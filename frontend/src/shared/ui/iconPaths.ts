/** 16 px line icons as SVG paths, in a plain `.ts` file so tests and CodeMirror can use them. */
const PATHS = {
  sidebar: 'M3.5 3h9a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7A1.5 1.5 0 0 1 3.5 3ZM6.5 3v10',
  plus: 'M8 3.5v9M3.5 8h9',
  chevron: 'M6 4l4 4-4 4',
  chevronDown: 'M4.5 6.5 8 10l3.5-3.5',
  check: 'M3.5 8.5 6.5 11.5 12.5 4.5',
  newFolder: 'M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.5 1.5h4.9A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5ZM8 7v4M6 9h4',
  folderOpen: 'M2 11.5v-7A1.5 1.5 0 0 1 3.5 3h2.6l1.5 1.5h3.9A1.5 1.5 0 0 1 13 6v1M2 11.5 3.6 7.9A1.5 1.5 0 0 1 5 7h8.6a.8.8 0 0 1 .7 1.1l-1.6 3.9a1.5 1.5 0 0 1-1.4 1H3.5A1.5 1.5 0 0 1 2 11.5Z',
  folder: 'M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.5 1.5h4.9A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5Z',
  close: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  search: 'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM10.5 10.5 14 14',
  note: 'M4.5 2h4.5l3 3v8.5a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-11a.5.5 0 0 1 .5-.5ZM9 2v3h3M6 8.5h4M6 11h3',
  book: 'M2 3.5h4a2 2 0 0 1 2 2V13a1.5 1.5 0 0 0-1.5-1.5H2ZM14 3.5h-4a2 2 0 0 0-2 2V13a1.5 1.5 0 0 1 1.5-1.5H14Z',
  archive: 'M2.5 3h11v3h-11ZM3.5 6v6.5a.5.5 0 0 0 .5.5h8a.5.5 0 0 0 .5-.5V6M6.5 8.5h3',
  transfer: 'M3 5.5h9.5M10 3l2.5 2.5L10 8M13 10.5H3.5M6 8l-2.5 2.5L6 13',
  list: 'M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.5M2.5 8h.5M2.5 12h.5',
  board: 'M2.5 3h3v10h-3ZM6.5 3h3v6.5h-3ZM10.5 3h3v8h-3Z',
  image: 'M3.5 3h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM2.5 11l3-3 2.5 2.5 2-2 3.5 3.5M10.5 6.5h.01',
  table: 'M3.5 3h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM2.5 6.5h11M2.5 9.5h11M6.5 6.5V13',
  newTab: 'M3.5 3h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM2.5 6h11M8 8v3.5M6.25 9.75h3.5',
  pencil: 'M10.5 2.5l3 3-7.5 7.5H3v-3ZM9 4l3 3',
  export: 'M8 10V2.5M5 5.5l3-3 3 3M2.5 9.5v3a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3',
  pin: 'M6 2.5h4M6.5 2.5l-.5 4.5-2 2h8l-2-2-.5-4.5M8 9v4.5',
  more: 'M3.5 8h.5M7.75 8h.5M12 8h.5',
  expand: 'M9.5 2.5h4v4M13.5 2.5l-5 5M6.5 13.5h-4v-4M2.5 13.5l5-5',
  sliders: 'M3 5h6M12 5h1M3 11h1M7 11h6M10.5 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM5.5 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  // The image menu (editor/extensions/image/imageMenu.ts).
  textBlock: 'M3.5 4.5V3.5h9v1M8 3.5v9M6 12.5h4',
  bulletList: 'M6.5 4.5h7M6.5 8h7M6.5 11.5h7M3 4.5h.01M3 8h.01M3 11.5h.01',
  numberList: 'M6.5 4.5h7M6.5 8h7M6.5 11.5h7M2.5 3.5 3.5 3v3M2.5 9.75a.9.9 0 0 1 1.6-.4c.3.45-.1.9-1.6 2.15h1.7',
  taskBox: 'M4 3h8a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM5.5 8.25l1.75 1.75 3.25-4',
  quoteBlock: 'M3.5 3v10M6.5 4.5h6M6.5 8h6M6.5 11.5h4',
  codeBlock: 'M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9 3.5l-2 9',
  divider: 'M2.5 8h11M5 4.5h6M5 11.5h6',
  crop: 'M4.5 1.5v9a1 1 0 0 0 1 1h9M1.5 4.5h9a1 1 0 0 1 1 1v9',
  rotateLeft: 'M2.5 2.5v3.5H6M2.9 6a5.5 5.5 0 1 1 .1 4.5',
  rotateRight: 'M13.5 2.5v3.5H10M13.1 6a5.5 5.5 0 1 0-.1 4.5',
  undo: 'M5.5 3 2.5 6l3 3M2.5 6h6.75a3.75 3.75 0 0 1 0 7.5H6.5',
  caption: 'M3.5 2.5h9a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM3.5 12h9M5.5 14h5',
  reveal: 'M7 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9M9.5 2.5h4v4M13.5 2.5 8 8',
  trash: 'M2.5 4.5h11M6 4.5V3a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 .5.5v1.5M4 4.5l.6 8.6a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8.6M6.75 7v4.5M9.25 7v4.5',
} as const;

export type IconName = keyof typeof PATHS;

/** The SVG path of an icon, for code that builds DOM itself, such as CodeMirror widgets. */
export function iconPath(name: IconName): string {
  return PATHS[name];
}
