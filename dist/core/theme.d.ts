/** Colors and sizes, taken from Excalidraw's own palette (open-color) so drawings fit in. */
export interface Tone {
    stroke: string;
    fill: string;
}
export interface Theme {
    ink: string;
    muted: string;
    faint: string;
    rule: string;
    paper: string;
    sunk: string;
    accent: Tone;
    tones: Record<"neutral" | "info" | "success" | "warning" | "danger", Tone>;
    series: Tone[];
    /** Font sizes in px. */
    size: {
        tiny: number;
        small: number;
        body: number;
        h3: number;
        h2: number;
        h1: number;
    };
    /** Stack gap names to px. */
    gap: Record<string, number>;
    /** Corner style, fill style and wobble of the drawing. */
    sketch: {
        roughness: number;
        fill: "hachure" | "cross-hatch" | "solid" | "zigzag";
    };
}
export declare const defaultTheme: Theme;
/** Maps the many variant names the library uses to one tone. */
export declare function toneOf(theme: Theme, variant: unknown): Tone;
