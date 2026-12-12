/** The Heroicons name for a lucide-style name, or null. */
export declare function resolveIcon(name: unknown, category?: unknown): string | null;
type Pt = [number, number];
/** Flattens an SVG path (24x24 space) into polylines; each closed or open subpath is one list. */
export declare function flattenPath(d: string, steps?: number): Pt[][];
/** Polylines of a Heroicon in a 24x24 box. */
export declare function iconPolylines(name: string): Pt[][];
export {};
