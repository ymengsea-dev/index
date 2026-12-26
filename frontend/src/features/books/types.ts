import type { Book } from '../../shared/ipc/types.ts';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';

export interface BookDetailsUpdate {
  id: string;
  title: string;
  pages: number;
  /** JPEG bytes of the first page. */
  cover: number[];
}

/** One line of the PDF's outline, the book's table of contents (R-5). */
export interface OutlineEntry {
  readonly title: string;
  readonly dest: unknown;
  readonly items: readonly OutlineEntry[];
}

export interface ContentsProps {
  readonly doc: PDFDocumentProxy;
  readonly onPick: (page: number) => void;
}

export interface PageStackProps {
  readonly doc: PDFDocumentProxy;
  readonly pageCount: number;
  /** Page one's size. Every slot uses it, so the stack's height is known up front. */
  readonly pageSize: PageSize;
  readonly layout: Layout;
  readonly zoom: Zoom;
  readonly spot: ReadingSpot;
  /** Scrolls to `spot` whenever this number changes, such as after "go to page". */
  readonly jumpId: number;
  readonly onSpotChange: (spot: ReadingSpot) => void;
  readonly onScaleChange: (scale: number) => void;
}

export interface ScrollPagesProps {
  readonly doc: PDFDocumentProxy;
  readonly pageCount: number;
  readonly scale: number;
  readonly pageHeight: number;
  readonly pageWidth: number;
  readonly scrollTop: number;
  readonly viewportHeight: number;
}

export interface PdfPageProps {
  readonly doc: PDFDocumentProxy;
  readonly pageNumber: number;
  readonly scale: number;
}

export type SidePanel = 'none' | 'contents' | 'pages';

export interface ReaderToolbarProps {
  readonly title: string;
  readonly page: number;
  readonly pageCount: number;
  readonly scale: number;
  readonly zoom: Zoom;
  readonly layout: Layout;
  readonly panel: SidePanel;
  readonly onClose: () => void;
  readonly onGoTo: (page: number) => void;
  readonly onZoom: (zoom: Zoom) => void;
  readonly onLayout: (layout: Layout) => void;
  readonly onPanel: (panel: SidePanel) => void;
}

export interface OpenBook {
  readonly doc: PDFDocumentProxy;
  readonly pageSize: PageSize;
}

export interface ReaderViewProps {
  readonly book: Book;
  readonly onClose: () => void;
}

export interface ThumbnailsProps {
  readonly doc: PDFDocumentProxy;
  readonly pageCount: number;
  readonly pageSize: PageSize;
  readonly current: number;
  readonly onPick: (page: number) => void;
}

export interface BooksState {
  /** Most recently read first, or null while loading (R-2). */
  readonly books: readonly Book[] | null;
  readonly reload: () => void;
}

export type { PDFDocumentProxy, PDFPageProxy, RenderTask };

export interface BookDetails {
  readonly title: string | null;
  readonly pages: number;
  readonly cover: Uint8Array;
}

/** A page's size at 100% zoom, in CSS pixels. */
export interface PageSize {
  readonly width: number;
  readonly height: number;
}

export type Zoom = { readonly kind: 'fitWidth' } | { readonly kind: 'fitPage' } | { readonly kind: 'custom'; readonly scale: number };

export type Layout = 'scroll' | 'single';

/** Where reading stopped: a page counting from 1, and how far down it, from 0 to 1. */
export interface ReadingSpot {
  readonly page: number;
  readonly position: number;
}
