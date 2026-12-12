export const SOURCE = "https://github.com/Sarcastic-Soul/openui-excalidraw";
/** Serializes elements (and image files) as a .excalidraw document that Excalidraw opens. */
export function toExcalidrawFile(elements, files = {}, appState = {}) {
    const file = {
        type: "excalidraw",
        version: 2,
        source: SOURCE,
        elements: elements.filter((el) => !el.isDeleted),
        appState: { gridSize: 20, viewBackgroundColor: "#ffffff", ...appState },
        files,
    };
    return JSON.stringify(file, null, 2);
}
