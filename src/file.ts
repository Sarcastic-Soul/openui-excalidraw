/** The .excalidraw file format (what Excalidraw's "Save to disk" writes). */
export interface ExcalidrawFile {
  type: "excalidraw";
  version: 2;
  source: string;
  elements: readonly unknown[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
}

export const SOURCE = "https://github.com/Sarcastic-Soul/openui-excalidraw";

/** Serializes elements (and image files) as a .excalidraw document that Excalidraw opens. */
export function toExcalidrawFile(
  elements: readonly unknown[],
  files: Record<string, unknown> = {},
  appState: Record<string, unknown> = {},
): string {
  const file: ExcalidrawFile = {
    type: "excalidraw",
    version: 2,
    source: SOURCE,
    elements: elements.filter((el) => !(el as { isDeleted?: boolean }).isDeleted),
    appState: { gridSize: 20, viewBackgroundColor: "#ffffff", ...appState },
    files,
  };
  return JSON.stringify(file, null, 2);
}
