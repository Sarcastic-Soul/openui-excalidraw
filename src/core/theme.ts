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
  size: { tiny: number; small: number; body: number; h3: number; h2: number; h1: number };
  /** Stack gap names to px. */
  gap: Record<string, number>;
  /** Corner style, fill style and wobble of the drawing. */
  sketch: { roughness: number; fill: "hachure" | "cross-hatch" | "solid" | "zigzag" };
}

export const defaultTheme: Theme = {
  ink: "#1e1e1e",
  muted: "#868e96",
  faint: "#ced4da",
  rule: "#adb5bd",
  paper: "#ffffff",
  sunk: "#f8f9fa",
  accent: { stroke: "#1971c2", fill: "#a5d8ff" },
  tones: {
    neutral: { stroke: "#495057", fill: "#e9ecef" },
    info: { stroke: "#1971c2", fill: "#d0ebff" },
    success: { stroke: "#2f9e44", fill: "#d3f9d8" },
    warning: { stroke: "#e67700", fill: "#fff3bf" },
    danger: { stroke: "#e03131", fill: "#ffe3e3" },
  },
  series: [
    { stroke: "#1971c2", fill: "#a5d8ff" },
    { stroke: "#e8590c", fill: "#ffd8a8" },
    { stroke: "#2f9e44", fill: "#b2f2bb" },
    { stroke: "#e03131", fill: "#ffc9c9" },
    { stroke: "#0c8599", fill: "#99e9f2" },
    { stroke: "#f08c00", fill: "#ffec99" },
    { stroke: "#5c940d", fill: "#d8f5a2" },
    { stroke: "#c2255c", fill: "#fcc2d7" },
  ],
  size: { tiny: 12, small: 14, body: 16, h3: 20, h2: 24, h1: 30 },
  gap: { none: 0, xs: 4, s: 8, m: 16, l: 24, xl: 32, "2xl": 48 },
  sketch: { roughness: 1, fill: "hachure" },
};

/** Maps the many variant names the library uses to one tone. */
export function toneOf(theme: Theme, variant: unknown): Tone {
  switch (variant) {
    case "info":
      return theme.tones.info;
    case "success":
      return theme.tones.success;
    case "warning":
      return theme.tones.warning;
    case "error":
    case "danger":
    case "destructive":
      return theme.tones.danger;
    default:
      return theme.tones.neutral;
  }
}
