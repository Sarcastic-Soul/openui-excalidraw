/** Narrow layouts: words are never split across lines. */
import { describe, expect, it } from "vitest";
import { OpenUIScene, estimateLineWidth } from "../src";

const WORDS = ["Extraordinarily", "Internationalization", "Revenue", "Uncharacteristically", "Customer", "Subscription", "Quarterly", "Accounts"];

function draw(program: string, width: number) {
  const scene = new OpenUIScene({ measure: estimateLineWidth, width, frameName: false });
  const result = scene.update(program, false);
  scene.dispose();
  return result.elements;
}

/** Every word on the canvas is a whole word from the source, or a cut one ending in "…". */
function splitWords(elements: ReturnType<typeof draw>) {
  const bad: string[] = [];
  for (const el of elements) {
    if (el.type !== "text") continue;
    for (const word of String((el as unknown as { text: string }).text).split(/\s+/).filter(Boolean)) {
      if (word.endsWith("…")) continue;
      const clean = word.replace(/[.,:;!?()]/g, "");
      if (/^[A-Za-z]{4,}$/.test(clean) && !WORDS.includes(clean) && !/^(card|text|words)$/i.test(clean)) bad.push(word);
    }
  }
  return bad;
}

describe("narrow layouts", () => {
  it("a row of four cards at 420 px wraps instead of splitting words", () => {
    const cards = WORDS.slice(0, 4).map((w) => `Card([TextContent("${w}", "large-heavy"), TextContent("${w} words")])`);
    const elements = draw(`root = Stack([${cards.join(", ")}], "row")`, 420);
    expect(splitWords(elements)).toEqual([]);
    // The cards went onto more than one line, each at least 120 px wide
    const frames = elements.filter((e) => e.type === "rectangle" && (e.customData as any)?.openui?.component === "Card");
    expect(frames).toHaveLength(4);
    expect(new Set(frames.map((f) => Math.round(f.y))).size).toBeGreaterThan(1);
    for (const f of frames) expect(f.width).toBeGreaterThanOrEqual(120);
  });

  it("a row with room for every card stays on one line", () => {
    const cards = ["A", "B", "C"].map((w) => `Card([TextContent("${w}")])`);
    const elements = draw(`root = Stack([${cards.join(", ")}], "row")`, 760);
    const frames = elements.filter((e) => e.type === "rectangle" && (e.customData as any)?.openui?.component === "Card");
    expect(new Set(frames.map((f) => Math.round(f.y))).size).toBe(1);
  });

  it("table cells at 300 px wrap at spaces or cut a word with an ellipsis", () => {
    const cols = WORDS.slice(0, 5).map((w, i) => `Col("${w}", ["${WORDS[(i + 3) % WORDS.length]} ${WORDS[(i + 5) % WORDS.length]}", "${WORDS[(i + 1) % WORDS.length]}"])`);
    const elements = draw(`root = Table([${cols.join(", ")}])`, 300);
    expect(splitWords(elements)).toEqual([]);
    const texts = elements.filter((e) => e.type === "text").map((e) => (e as unknown as { text: string }).text);
    expect(texts.length).toBeGreaterThan(10);
  });

  it("code still breaks long tokens so nothing is hidden", () => {
    const token = "averyveryverylongidentifierthatcannotfitanywhereinthisbox";
    const elements = draw(`root = CodeBlock("ts", "const ${token} = 1")`, 240);
    const code = elements.filter((e) => e.type === "text").map((e) => (e as unknown as { text: string }).text.replace(/\n/g, "")).join("");
    expect(code).toContain(token);
  });
});
