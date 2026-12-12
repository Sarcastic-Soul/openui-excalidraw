/**
 * The conformance test library (test/fixtures/1.0/library.json) with Excalidraw drawers, so the
 * spec cases can run through this renderer. Prop schemas follow upstream's runners
 * (lang-core conformance tests, MIT): z.any() per prop, the reactive mark on `$binding` props,
 * and library.json's own JSON schema for parsing.
 */
import fs from "node:fs";
import path from "node:path";
import { createLibrary, defineAction, defineComponent, defineFunction, markReactive, type Library } from "@openuidev/lang-core";
import * as z from "zod/v4";
import { drawer, standardDrawers, type ComponentDrawer } from "../src";
import { textField } from "../src/draw/forms";

export const FIXTURES = path.resolve(process.env.OPENUI_FIXTURES ?? path.join(__dirname, "fixtures/1.0"));

type Dict = Record<string, unknown>;
type Params = { properties?: Dict };

export const spec = JSON.parse(fs.readFileSync(path.join(FIXTURES, "library.json"), "utf8")) as {
  root: string;
  schema: { $defs: Record<string, Params>; actions?: Record<string, { params: Params }>; functions?: Record<string, { description: string; params: Params }> };
  components: Record<string, { signature: string; description: string }>;
};

function props({ properties = {} }: Params, bindable = new Set<string>()) {
  const shape = Object.keys(properties).map((key) => {
    const s = z.any();
    if (bindable.has(key)) markReactive(s);
    return [key, s];
  });
  return z.object(Object.fromEntries(shape));
}

/** Implementations of library.json's functions, which a client supplies. */
export const FUNCTIONS: Record<string, (args: Dict) => unknown> = {
  Upper: ({ text }) => String(text ?? "").toUpperCase(),
};

const S = standardDrawers;

/** Drawers for the twelve test components; most are the standard ones. */
export const fixtureDrawers: Record<string, ComponentDrawer> = {
  Stack: S.Stack,
  Card: drawer({
    draw: (p, d, box) => {
      const frame = d.rect("frame", box.x, box.y, box.width, 0, { rounded: true });
      let y = box.y + 14;
      if (p.title) y += d.text("title", box.x + 16, y, box.width - 32, p.title, { size: d.theme.size.h3 }).height + 10;
      y += d.stack(p.children, { x: box.x + 16, y, width: box.width - 32 }, { gap: 10 }).height + 14;
      frame.height = y - box.y;
      return { width: box.width, height: y - box.y };
    },
  }),
  Text: drawer({
    draw: (p, d, box) => d.text("t", box.x, box.y, box.width, p.text, { size: p.variant === "heading" ? d.theme.size.h2 : d.theme.size.body }),
  }),
  Tag: S.Tag,
  Metric: drawer({
    draw: (p, d, box) => {
      const label = d.text("label", box.x, box.y, box.width, p.label, { size: d.theme.size.small, color: d.theme.muted });
      const value = d.text("value", box.x, box.y + label.height + 4, box.width, p.value, { size: d.theme.size.h2 });
      return { width: box.width, height: label.height + 4 + value.height };
    },
  }),
  Button: S.Button,
  Form: drawer({
    draw: (p, d, box) => d.inForm(String(p.name ?? "form"), (f) => f.stack(p.children, box, { gap: 12 })),
  }),
  // The test library's Input stores form values as { value, componentType: "input" }.
  Input: drawer({ draw: (p, d, box) => textField(d, p, box, false, "input") }),
  Select: S.Select,
  SelectItem: S.SelectItem,
  Table: S.Table,
  Col: S.Col,
};

export const fixtureLibrary = {
  ...createLibrary({
    components: Object.entries(spec.components).map(([name, { signature, description }]) =>
      defineComponent({
        name,
        description,
        props: props(spec.schema.$defs[name], new Set([...signature.matchAll(/(\w+)\??: \$binding</g)].map((m) => m[1]))),
        component: fixtureDrawers[name],
      }),
    ),
    functions: Object.entries(spec.schema.functions ?? {}).map(([name, f]) =>
      defineFunction({ name, description: f.description, params: props(f.params), fn: FUNCTIONS[name] as never }),
    ),
    actions: Object.entries(spec.schema.actions ?? {}).map(([name, a]) => defineAction({ name, description: "", params: props(a.params) })) as never,
    root: spec.root,
  }),
  toJSONSchema: () => spec.schema,
} as unknown as Library<ComponentDrawer>;

export const readFixture = (...p: string[]) => fs.readFileSync(path.join(FIXTURES, ...p), "utf8");
export const fixtureDirs = (...p: string[]) =>
  fs
    .readdirSync(path.join(FIXTURES, ...p), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
