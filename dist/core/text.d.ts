/**
 * Fonts and text measurement, matched to how Excalidraw sizes text elements:
 * width = widest line from canvas measureText, height = lines x fontSize x lineHeight.
 */
/** The Excalidraw font families this renderer uses (values of Excalidraw's FONT_FAMILY). */
export declare const FONT: {
    /** Excalifont: the hand-drawn default. */
    readonly hand: 5;
    /** Nunito: a clean sans for dense data. */
    readonly sans: 6;
    /** Comic Shanns: Excalidraw's code font. */
    readonly code: 8;
};
export type FontKind = keyof typeof FONT;
export declare const lineHeightOf: (family: number) => number;
export declare const cssFont: (size: number, family: number) => string;
/** Measures one line of text in px. */
export type LineMeasurer = (line: string, size: number, family: number) => number;
/**
 * Width estimate without a canvas (Node, tests, the CLI). Tuned against Excalifont in Chrome;
 * the browser uses the real font through canvas measureText.
 */
export declare const estimateLineWidth: LineMeasurer;
/** Canvas measurement with the real Excalidraw fonts, or the estimate where there is no DOM. */
export declare function createLineMeasurer(): LineMeasurer;
/** Load the fonts before measuring, so the first layout already has the right widths. */
export declare function loadFonts(): Promise<void>;
export interface TextBlock {
    /** Lines joined with "\n": the text Excalidraw stores. */
    text: string;
    lines: string[];
    width: number;
    height: number;
}
/** Wraps text to maxWidth (words first, then characters for long words) and measures it. */
export declare function layoutText(measure: LineMeasurer, raw: string, size: number, family: number, maxWidth?: number): TextBlock;
/** Cuts text to one line of maxWidth with an ellipsis. */
export declare function truncate(measure: LineMeasurer, raw: string, size: number, family: number, maxWidth: number): string;
