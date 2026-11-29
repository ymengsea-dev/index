import { Facet } from '@codemirror/state';

/** What the editor needs from the app to add and handle images. NoteView provides it. */
export interface ImageHost {
  /** Asks for an image, copies it into the vault and returns its Markdown, or null if cancelled. */
  readonly add: () => Promise<string | null>;
  /** Shows the file in Finder. */
  readonly reveal: (path: string) => Promise<void>;
  /** Tells the user that something went wrong. */
  readonly showError: (cause: unknown) => void;
}

export const imageHost = Facet.define<ImageHost, ImageHost | null>({
  combine: (values) => values[0] ?? null,
});
