/**
 * Level 1 of the OpenUI 1.0 conformance suite (spec/language.md Appendix B; rules in
 * test/fixtures/1.0/README.md), against the @openuidev/lang-core this package ships with.
 * The runner is upstream's (lang-core src/__tests__/conformance.test.ts, MIT), using the
 * published package instead of its sources.
 *
 * On top of it, every program case is also streamed into an OpenUIScene (the Excalidraw
 * renderer, through createRendererRuntime) chunk by chunk. The check: drawing never throws,
 * and the tree the renderer draws at stream end summarizes to the expected `root`.
 */
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  createParser,
  createStore,
  createStreamingParser,
  evaluate,
  evaluateRoot,
  jsonToOpenUI,
  mergeStatements,
  parseStructuredRules,
  validate,
  type ElementNode,
  type EvaluationContext,
  type LibraryJSONSchema,
  type OpenUIError,
  type ParseResult,
} from "@openuidev/lang-core";
import { afterAll, describe, expect, it } from "vitest";
import { OpenUIScene, estimateLineWidth } from "../src";
import { FIXTURES, FUNCTIONS, fixtureDirs, fixtureLibrary, readFixture, spec } from "./fixture-library";

type Dict = Record<string, unknown>;
type Call = { description?: string; params: { properties?: Dict } };

const schema = spec.schema as unknown as LibraryJSONSchema;
const library = fixtureLibrary;
const functions = Object.fromEntries(Object.entries(spec.schema.functions ?? {}).map(([name, f]) => [name, { ...f, fn: FUNCTIONS[name] }]));
const actionParams = Object.fromEntries(Object.entries(schema.actions ?? {}).map(([name, a]) => [name, Object.keys((a as Call).params.properties ?? {})]));
const json = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const same = (a: unknown, b: unknown) => isDeepStrictEqual(json(a), json(b));

// ─── Summary (README, "How the tree is summarized") ───

type Ev = (ast: unknown) => unknown;

function summarizeAction(s: Dict, ev: Ev): Dict {
  switch (s.type) {
    case "continue_conversation":
      return { action: "ToAssistant", args: s.context == null ? [s.message] : [s.message, s.context] };
    case "open_url":
      return { action: "OpenUrl", args: [s.url] };
    case "set":
      return { action: "Set", args: [s.target, ev(s.valueAST) ?? null] };
    case "reset":
      return { action: "Reset", args: s.targets };
    case "run":
      return { action: "Run", args: [s.statementId] };
    default: {
      const params = (s.params as Dict) ?? {};
      const keys = actionParams[s.name as string] ?? Object.keys(params);
      return { action: s.name, args: keys.map((k) => summarize(params[k], ev)) };
    }
  }
}

function summarize(v: unknown, ev: Ev): unknown {
  if (v == null || typeof v !== "object") return v ?? null;
  if (Array.isArray(v)) return v.map((x) => summarize(x, ev));
  const o = v as Dict;
  if (o.type === "element") {
    const props = Object.entries(o.props as Dict)
      .map(([k, pv]) => [k, summarize(pv, ev)])
      .filter(([, s]) => s !== null);
    return { type: o.typeName, props: Object.fromEntries(props) };
  }
  if (Array.isArray(o.steps)) return { actions: (o.steps as Dict[]).map((s) => summarizeAction(s, ev)) };
  if (o.__reactive === "assign") return { $binding: o.target };
  return Object.fromEntries(Object.entries(o).map(([k, pv]) => [k, summarize(pv, ev)]));
}

function evaluateResult(result: ParseResult) {
  const store = createStore();
  store.initialize(result.stateDeclarations ?? {}, {});
  const ctx: EvaluationContext = {
    getState: (name) => store.get(name) ?? null,
    resolveRef: (name) => {
      const q = result.queryStatements.find((s) => s.statementId === name);
      if (q) return q.defaultsAST ? evaluate(q.defaultsAST, ctx) : null;
      const m = result.mutationStatements.some((s) => s.statementId === name);
      return m ? { status: "idle", data: null, error: null } : null;
    },
    functions,
    actions: schema.actions,
  } as EvaluationContext;
  const runtimeErrors: OpenUIError[] = [];
  const tree = evaluateRoot(result, { ctx, library, store, errors: runtimeErrors });
  const errorObjects = [...result.meta.errors.map((e) => ({ source: "parser", ...e, path: e.path || undefined })), ...runtimeErrors];
  return {
    tree,
    root: summarize(tree, (ast) => evaluate(ast as never, ctx)),
    errors: errorObjects.map(({ code, statementId }) => ({ code, statementId })),
    errorObjects,
    unresolved: result.meta.unresolved,
    orphans: result.meta.orphaned,
    incomplete: result.meta.incomplete,
    state: json(result.stateDeclarations ?? {}),
  };
}

// ─── Comparison (README, "Comparison") ───

function claims(expected: Dict[], actual: object[]): boolean {
  const pool = [...actual] as Dict[];
  return [...expected]
    .sort((a, b) => Object.keys(b).length - Object.keys(a).length)
    .every((e) => {
      const i = pool.findIndex((a) => Object.entries(e).every(([k, v]) => same(v, a[k] ?? null)));
      return i !== -1 && pool.splice(i, 1).length === 1;
    });
}

const asSet = (xs: unknown) => (Array.isArray(xs) ? [...new Set(xs)].sort() : xs);
const COMPARE: Record<string, (want: unknown, got: unknown) => boolean> = {
  root: same,
  errors: (w, g) => (w as Dict[]).length === (g as Dict[]).length && claims(w as Dict[], g as Dict[]),
  unresolved: (w, g) => same(asSet(w), asSet(g)),
  orphans: (w, g) => same(asSet(w), asSet(g)),
  incomplete: same,
  state: same,
  statements: same,
  errorObjects: (w, g) => claims(w as Dict[], g as Dict[]),
};
const OPTIONAL = ["state", "statements", "errorObjects"];

function check(id: string, expected: Dict, result: ParseResult, statements?: string[]): string[] {
  const actual: Dict = { ...evaluateResult(result), statements };
  const diffs = Object.entries(COMPARE)
    .filter(([k, ok]) => (k in expected || !OPTIONAL.includes(k)) && !ok(expected[k], actual[k]))
    .map(([k]) => `${k}: expected ${JSON.stringify(expected[k])}, got ${JSON.stringify(actual[k])}`);
  if (id.includes("-roundtrip-") && actual.tree) {
    const text = jsonToOpenUI(actual.tree as ElementNode, library);
    const again = evaluateResult(parse(text)).root;
    if (!same(again, expected.root)) diffs.push(`roundtrip: ${JSON.stringify(text)} parses to ${JSON.stringify(again)}`);
  }
  return diffs;
}

const parse = (text: string) => createParser(schema, spec.root).parse(text);

/** The program text (or chunks) of a case, with editing patches merged. */
function programOf(files: Record<string, string>): { chunks: string[]; statements?: string[] } {
  if (files["chunks.json"]) return { chunks: JSON.parse(files["chunks.json"]) as string[] };
  const patch = files["patch.oui"];
  if (patch === undefined) return { chunks: [files["input.oui"]] };
  const merged = mergeStatements(files["input.oui"], patch);
  const statements = merged.split("\n").flatMap((l) => /^(\$?\w+)\s*=(?!=)/.exec(l)?.[1] ?? []);
  return { chunks: [merged], statements };
}

function runProgram(id: string, files: Record<string, string>): string[] {
  const expected = JSON.parse(files["expected.json"]) as Dict;
  if (files["chunks.json"]) {
    const chunks = JSON.parse(files["chunks.json"]) as string[];
    const parser = createStreamingParser(schema, spec.root);
    chunks.forEach((chunk, i) => parser.push(chunk, i === chunks.length - 1));
    return [
      ...check(id, expected, parser.getResult(true)).map((d) => `streamed ${d}`),
      ...check(id, expected, parse(chunks.join(""))).map((d) => `batch ${d}`),
    ];
  }
  const { chunks, statements } = programOf(files);
  return check(id, expected, parse(chunks[0]), statements);
}

function runValidation(files: Record<string, string>): string[] {
  const { cases } = JSON.parse(files["validation.json"]) as { cases: { rules: unknown; value: unknown; valid: boolean }[] };
  return cases.flatMap(({ rules, value, valid }, i) => {
    const error = validate(value, parseStructuredRules(rules));
    if ((error === undefined) === valid) return [];
    return [`case ${i} ${JSON.stringify(rules)} ${JSON.stringify(value)}: got ${JSON.stringify(error)}`];
  });
}

/**
 * What the fixture library should put on the canvas for an expected tree: the texts it must
 * show and how many of each component it draws. Select items only show when the menu is open,
 * and Input shows its value or placeholder, so those are only counted.
 */
function expectedDrawing(root: unknown) {
  const texts: string[] = [];
  const counts: Record<string, number> = {};
  const show = (v: unknown) => {
    if (v != null && typeof v !== "object" && String(v).trim()) texts.push(String(v));
  };
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach((x) => walk(x));
    if (!v || typeof v !== "object") return;
    const node = v as { type?: string; props?: Dict };
    if (!node.type || !node.props) return;
    const p = node.props;
    const count = (drawn: boolean) => drawn && (counts[node.type!] = (counts[node.type!] ?? 0) + 1);
    switch (node.type) {
      case "Text":
      case "Tag":
        show(p.text);
        count(!!String(p.text ?? "").trim());
        return;
      case "Metric":
        show(p.label);
        show(p.value);
        count(true);
        return;
      case "Button":
        show(p.label);
        count(true);
        return;
      case "Card":
        show(p.title);
        count(true);
        return walk(p.children);
      case "Input":
      case "Select":
        count(true);
        return;
      case "Table": {
        const cols = (Array.isArray(p.columns) ? p.columns : []) as { props?: Dict }[];
        count(cols.length > 0);
        for (const c of cols) {
          show(c.props?.label);
          // A cell is a component, or a value written out as text (arrays and objects as JSON)
          for (const cell of Array.isArray(c.props?.data) ? c.props.data : []) {
            if (cell && typeof cell === "object" && (cell as { type?: string }).type && (cell as { props?: Dict }).props) walk(cell);
            else if (cell && typeof cell === "object") texts.push(JSON.stringify(cell));
            else show(cell);
          }
        }
        return;
      }
      default:
        for (const value of Object.values(p)) walk(value);
    }
  };
  walk(root);
  return { texts, counts };
}

/**
 * Stream the case into the Excalidraw renderer, as the demo does, and check what it drew: the
 * tree at stream end, the texts on the canvas and the number of each component. Editing cases
 * draw the program first, then stream the patch through scene.applyPatch.
 */
function runDrawn(files: Record<string, string>): string[] {
  const expected = JSON.parse(files["expected.json"]) as Dict;
  const scene = new OpenUIScene({ library, measure: estimateLineWidth, showIssues: false });
  try {
    let result;
    const chunks = files["chunks.json"] ? (JSON.parse(files["chunks.json"]) as string[]) : [files["input.oui"]];
    let text = "";
    for (const chunk of chunks) scene.update((text += chunk), true);
    result = scene.update(text, false);
    const diffs: string[] = [];
    if (files["patch.oui"] !== undefined) {
      const patch = files["patch.oui"];
      for (let end = 8; end < patch.length; end += 8) scene.applyPatch(patch.slice(0, end), true);
      result = scene.applyPatch(patch, false);
      const statements = (scene.text ?? "").split("\n").flatMap((l) => /^(\$?\w+)\s*=(?!=)/.exec(l)?.[1] ?? []);
      if (expected.statements && !same(statements, expected.statements))
        diffs.push(`drawn statements: expected ${JSON.stringify(expected.statements)}, got ${JSON.stringify(statements)}`);
    }
    if (!("root" in expected)) return diffs;
    const ctx = result.view.evaluationContext;
    const root = summarize(result.tree.root, (ast) => (ctx ? evaluate(ast as never, ctx) : null));
    if (!same(root, expected.root)) diffs.push(`drawn root: expected ${JSON.stringify(expected.root)}, got ${JSON.stringify(root)}`);
    // The canvas itself
    const want = expectedDrawing(expected.root);
    const norm = (t: string) => t.replace(/\s+/g, " ").trim();
    const drawnTexts = result.elements.filter((e) => e.type === "text").map((e) => norm(String((e as unknown as { text: string }).text)));
    const missing = want.texts.filter((t) => !drawnTexts.includes(norm(t)));
    if (missing.length) diffs.push(`texts not drawn: ${JSON.stringify(missing)} (drawn: ${JSON.stringify(drawnTexts)})`);
    const keys: Record<string, Set<string>> = {};
    for (const e of result.elements) {
      const ou = (e.customData as { openui?: { component: string; key: string } } | undefined)?.openui;
      if (ou) (keys[ou.component] ??= new Set()).add(ou.key);
    }
    for (const [type, n] of Object.entries(want.counts)) {
      const got = keys[type]?.size ?? 0;
      if (got !== n) diffs.push(`${type}: expected ${n} drawn, got ${got}`);
    }
    if (expected.root && result.elements.length < 2) diffs.push(`only ${result.elements.length} elements drawn`);
    return diffs;
  } catch (e) {
    return [`drawing threw: ${e instanceof Error ? e.stack : String(e)}`];
  } finally {
    scene.dispose();
  }
}

// ─── Registration ───

const results: Record<string, { status: string; diffs?: string[] }> = {};

describe("OpenUI conformance fixtures", () => {
  for (const area of fixtureDirs()) {
    for (const name of fixtureDirs(area)) {
      const id = `${area}/${name}`;
      const files = () => Object.fromEntries(fs.readdirSync(path.join(FIXTURES, id)).map((f) => [f, readFixture(id, f)]));
      it(id, () => {
        const f = files();
        const diffs = f["validation.json"] ? runValidation(f) : runProgram(id, f);
        results[id] = diffs.length ? { status: "fail", diffs } : { status: "pass" };
        if (diffs.length) expect.fail(`${id}\n  ${diffs.join("\n  ")}`);
      });
      if (!fs.existsSync(path.join(FIXTURES, id, "validation.json")))
        it(`${id}#drawn`, () => {
          const diffs = runDrawn(files());
          results[`${id}#drawn`] = diffs.length ? { status: "fail", diffs } : { status: "pass" };
          if (diffs.length) expect.fail(`${id}#drawn\n  ${diffs.join("\n  ")}`);
        });
    }
  }

  afterAll(() => {
    const report = process.env.OPENUI_CONFORMANCE_REPORT;
    if (report) fs.writeFileSync(report, JSON.stringify(results, null, 2) + "\n");
  });
});
