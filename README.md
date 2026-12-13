# OpenUI for Excalidraw

Demo video (1 min): https://youtu.be/1rnlnmm4EyQ

Stream an OpenUI Lang answer onto an Excalidraw canvas as real Excalidraw shapes, and keep it working: the drawn buttons, toggles, selects and sliders still run.

![A support desk drawn on Excalidraw after picking a region, turning on a switch, dragging the slider and opening the chart tab](docs/screenshots/support-desk-after.png)

There are no screenshots or embedded web pages on the canvas. Every card, button, table cell and chart bar is a native Excalidraw rectangle, ellipse, line, text or frame. You can move it, restyle it, export it as a `.excalidraw` file, or draw arrows to it.

## What works

- **Streaming.** Each chunk updates the canvas in place. Element ids come from the statement and component that drew them, so a growing answer changes elements instead of replacing them. In the e2e test, more than 80% of the elements drawn mid-stream keep their id until the end; the unit test sees more than 95%.
- **Live UI.** Everything goes through `createRendererRuntime` from `@openuidev/lang-core/runtime`:
  - clicking a drawn button runs its action (`view.triggerAction`);
  - checkboxes, switches, radios, chips and option cards flip;
  - selects open a drawn menu;
  - sliders follow a click or a drag;
  - clicking a text field opens an input over it, and each keystroke updates state (`getFieldValue` and `setFieldValue`);
  - queries and mutations run through `toolProvider`.

  Anything that depends on `$state` redraws.
- **Forms.** Validation rules run on submit. Errors are drawn under the fields. Form values reach `onAction` as `formState`.
- **Your edits stay.**
  - Switch the demo to edit mode and the canvas is plain Excalidraw again.
  - Moving the frame moves the whole UI. Resizing the frame lays the UI out again at the new width once you let go.
  - Parts you move, restyle or delete stay that way across redraws.
  - Editing a drawn field with Excalidraw's own text editor writes the field's state.
  - Your own drawings next to the UI are never touched.
- **Edits to the answer.** `ui.applyPatch(reply)` merges an edit-mode reply (only the changed statements) into the drawn answer with lang-core's `mergeStatements`, while it streams. Statements the edit does not touch keep their elements and ids, so your moves and restyles stay.
- **Mistakes show on the canvas.** Unknown components, render errors and other runtime errors (also sent to `onError`), and names that are used but never defined, are drawn as a dashed note under the UI once the answer is complete, for example `[Unknown: Sparkline] in mystery`.
- **Export.** Save the canvas as a `.excalidraw` file, or turn OpenUI Lang into elements or a file with no canvas at all (`openuiToExcalidrawElements`, `openuiToExcalidrawFile`).
- **All 82 components** of the standard `openuiLibrary` (`@openuidev/react-ui` 0.20.3) are drawn. The prop schemas and the system prompt are byte-for-byte the same as react-ui's, so a model prompted for react-ui can draw here.

| While streaming (a real Gateway answer) | After the stage filter is used |
| --- | --- |
| ![](docs/screenshots/live-streaming.png) | ![](docs/screenshots/live-crm-filtered.png) |

| Form validation | Filled form | Gallery: charts |
| --- | --- | --- |
| ![](docs/screenshots/form-validation.png) | ![](docs/screenshots/form-filled.png) | ![](docs/screenshots/gallery-charts.png) |

| An edit streamed into the answer | An answer with a mistake | Showcase: card blocks, images, carousel |
| --- | --- | --- |
| ![](docs/screenshots/support-desk-edited.png) | ![](docs/screenshots/broken-answer.png) | ![](docs/screenshots/showcase.png) |

All the screenshots are in [docs/screenshots](docs/screenshots). The Playwright tests take them, either while a program streams or after clicking on the drawn UI.

## Install

The package is not on npm. The built `dist/` is committed, so nothing is built on install and there is no install script. npm 12 refuses git and URL dependencies by default, so download the GitHub tarball and install the file:

```bash
curl -L -o openui-excalidraw.tgz https://codeload.github.com/Sarcastic-Soul/openui-excalidraw/tar.gz/refs/heads/master
npm install ./openui-excalidraw.tgz
```

If you allow it, npm can also fetch it directly:

```bash
npm install --allow-remote=root https://codeload.github.com/Sarcastic-Soul/openui-excalidraw/tar.gz/refs/heads/master
# or
npm install --allow-git=root github:Sarcastic-Soul/openui-excalidraw
```

All three were tried on npm 12.2 in empty projects. Older npm versions install the URL or `github:` form with no flag.

Your app must have the peer dependencies installed: `react` and `react-dom` (18 or 19) and `@excalidraw/excalidraw` (0.18). Node 20 or newer. `@openuidev/lang-core` and `zod` come with the package.

## Usage

```tsx
import { useEffect, useRef, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { renderOpenUIToExcalidraw } from "openui-excalidraw";

export function Canvas({ stream }: { stream: AsyncIterable<string> }) {
  const box = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);

  useEffect(() => {
    if (!api) return;
    const ui = renderOpenUIToExcalidraw(api, {
      container: box.current, // optional: tells this canvas apart when a page has several
      onAction: (event) => console.log("to the assistant:", event), // @ToAssistant, form submits
      // toolProvider: { listTickets: async (args) => ... }, // for Query and Mutation
    });
    let stopped = false;
    (async () => {
      let text = "";
      for await (const chunk of stream) {
        if (stopped) return;
        ui.update((text += chunk), true);
      }
      ui.update(text, false);
    })();
    return () => {
      stopped = true;
      ui.dispose(); // removes the listeners; pass { removeElements: true } to clear the drawing too
    };
  }, [api, stream]);

  return (
    <div ref={box} style={{ height: 600 }}>
      <Excalidraw excalidrawAPI={setApi} />
    </div>
  );
}
```

`renderOpenUIToExcalidraw` can also be called straight from the `excalidrawAPI` callback, before the canvas is in the DOM: clicks are caught on the document and matched to this canvas, so nothing needs to be mounted yet. With Vite, add `define: { "process.env.IS_PREACT": JSON.stringify("false") }` to the config, as Excalidraw's docs say. In a TypeScript app, the `import "@excalidraw/excalidraw/index.css"` line needs Vite's client types (`"types": ["vite/client"]` in `tsconfig.json`, which Vite's templates already have); without them tsc reports TS2882 for the CSS import.

This snippet is tested as is: a separate small Vite app installs the package from a tarball of the repo, renders `Canvas`, and a browser clicks a drawn button (see "Tests").

To edit the drawn answer, feed the model's edit-mode reply (only the statements that change) to `ui.applyPatch(replySoFar, true)` while it streams and `ui.applyPatch(reply, false)` at the end.

To get the system prompt for your model, use the same library:

```ts
import { openuiExcalidrawLibrary, standardPromptOptions } from "openui-excalidraw";
const systemPrompt = openuiExcalidrawLibrary.prompt(standardPromptOptions);
```

### API

| Export | What it does |
| --- | --- |
| `renderOpenUIToExcalidraw(api, options)` | Binds a renderer to a live canvas. Returns `update(text, isStreaming)`, `applyPatch(patch, isStreaming)`, `text`, `setInteractive(on)`, `toExcalidrawFile(onlyOpenUI?)`, `getElements()`, `scene` and `dispose({ removeElements })`. |
| `OpenUIScene` | The headless renderer: runtime plus layout pass, giving draft elements and hit regions. `update`, `applyPatch`, `issues`; `click(id)` and `type(id, text)` drive it in tests. |
| `openuiToExcalidrawElements(text, options)` / `openuiToExcalidrawFile(text, options)` | One-shot conversion, no canvas needed. Works in plain Node (`node -e 'import("openui-excalidraw")'`). |
| `openuiExcalidrawLibrary`, `standardDrawers`, `standardPromptOptions` | The standard library with Excalidraw drawers. |
| `Draw`, `drawer`, `itemsOf` | Write drawers for your own components; see `test/fixture-library.ts` for a small example. |

Options for `renderOpenUIToExcalidraw`:

| Option | Default | What it does |
| --- | --- | --- |
| `library` | `openuiExcalidrawLibrary` | The component library to draw with. |
| `width` | 760 | Width of the drawn UI on the canvas. |
| `origin` | `{ x: 0, y: 0 }` | Where the UI's top-left corner goes. |
| `frameName` | `"OpenUI"` | Title of the frame around the UI. |
| `theme` | | Colors, font sizes and gaps. |
| `toolProvider` | | Tools for `Query` and `Mutation`. |
| `initialState` | | Starting values for `$state`. |
| `onAction`, `onStateUpdate`, `onError`, `onParseResult` | | Runtime callbacks. |
| `interactive` | `true` | Clicks run the drawn UI. When false, the canvas behaves like plain Excalidraw. |
| `follow` | `true` | Keeps the drawing in view while it streams. |
| `loadImages` | `true` | Fetches image `src`s into Excalidraw files. Images that are not loaded yet are drawn as sketch placeholders. |
| `showIssues` | `true` | Draws the answer's errors in a note under the UI once streaming ends. |
| `container` | | The element that contains `<Excalidraw>`. Optional; needed only to tell canvases apart when a page has several. |

## How it works

1. **Runtime.** `OpenUIScene` drives `createRendererRuntime` the same way upstream's headless driver does: `render`, then `mount`/`commit`, then `render`. A store change calls `subscribe`, which schedules a redraw.
2. **Layout pass.**
   - Each component has a drawer. It takes a box `{x, y, width}` and returns the size it used: width in, height out.
   - Stacks, rows with wrap, justify and align, cards, tabs and tables are laid out this way.
   - Text is measured with canvas `measureText` in the real Excalidraw fonts:
     - Excalifont for the hand-drawn look;
     - Nunito for dense data;
     - Comic Shanns for code.
3. **Stable ids.** An element id is `<renderer>:<node path>|<part>`. The node path uses the statement name or `componentId`. On every pass, an element whose content did not change is reused as is. A changed one keeps its id and z-index and gets a new `version`. Excalidraw then updates it in place.
4. **Clicks.** A capture-phase `pointerdown` listener on the document checks that the pointer is on this canvas, the selection tool is active and the point is on a drawn control. If so, it handles the click and Excalidraw never sees it. Otherwise Excalidraw gets the event as usual. A filled shape or text of your own on top of a control takes the click instead.
5. **Whose elements.** The renderer only changes elements it wrote itself (by id). Copies you make with copy/paste, Ctrl+D or Alt-drag keep the OpenUI data on them but get new ids, so they are yours and stay as they are.
6. **Why not `convertToExcalidrawElements`.** Elements are built by hand as full Excalidraw elements rather than through Excalidraw's skeleton API, because the renderer needs ids that stay the same across stream chunks, its own `version` bumps so unchanged elements are not touched, `customData` on every element, exact text sizes and frame membership, and it must run in Node with no Excalidraw runtime loaded (Excalidraw's bundle does not import in plain Node).
7. **Icons.** The model's icon names (lucide style, such as `trash-2` or `circle-dollar-sign`) are mapped to Heroicons (MIT). The SVG paths are flattened into Excalidraw lines.

## Supported components: 82 of 82

All 82 components in react-ui's `openuiLibrary` have a drawer, `Slice` included. In react-ui 0.20.3's schemas `Slice(category, value)` is a data component: no chart takes it as a prop (PieChart, RadialChart and SingleStackedBarChart take `labels` and `values` arrays), so a valid program does not put it on screen. Its drawer is still there: a Slice on its own draws as a short `category: value` note, and Slice nodes passed in the `values` of PieChart, RadialChart or SingleStackedBarChart are drawn as that chart's slices. The unit test `test/renderer.test.ts` checks:

- the component list;
- the JSON schema;
- the system prompt against react-ui's own.

It also draws every prompt example.

| Group | Count | Components |
| --- | --- | --- |
| Layout | 10 | Stack, Tabs, TabItem, Accordion, AccordionItem, Steps, StepsItem, Carousel, Separator, Modal |
| Content | 11 | Card, CardHeader, TextContent, MarkDownRenderer, Callout, TextCallout, Image, ImageBlock, ImageGallery, CodeBlock, InlineHeader |
| Tables | 3 | Table, Col, EditableTable |
| Charts (2D) | 6 | BarChart, LineChart, AreaChart, RadarChart, HorizontalBarChart, Series |
| Charts (1D) | 4 | PieChart, RadialChart, SingleStackedBarChart, Slice |
| Charts (Scatter) | 3 | ScatterChart, ScatterSeries, Point |
| Forms | 19 | Form, FormControl, Label, Input, TextArea, Select, SelectItem, DatePicker, Slider, CheckBoxGroup, CheckBoxItem, RadioGroup, RadioItem, SwitchGroup, SwitchItem, Chips, ChipItem, OptionCards, OptionCard |
| Buttons | 3 | Button, Buttons, IconButton |
| Data Display | 6 | TagBlock, Tag, Icon, EntityList, ListBlock, ListItem |
| Cards | 17 | SnippetCardBlock, SnippetCardItem, OverviewCardBlock, OverviewCardItem, ContextCardBlock, ContextCardItem, CompositeCardBlock, CompositeCardItem, VisualCardBlock, VisualCardItem, Text, BoldText, IconText, ImageText, ImageTextLarge, MetricIndicatorInline, MetricIndicatorWithStrikethrough |

How some components are drawn:

- Markdown supports headings, lists, task lists, quotes, code fences, tables and rules.
- Charts use hachure fills with axes, legends and value labels.
- Modals and select menus are drawn as overlays on top of the UI.

## Conformance

The OpenUI 1.0 conformance cases (`spec/fixtures/1.0` from the OpenUI repo, MIT) are copied into `test/fixtures/1.0`. They run through two runners:

- `test/conformance.test.ts`: level 1, the program cases;
- `test/conformance.interactions.test.ts`: level 2, `interactions.json`.

Both drawn runs use the fixtures' own twelve-component test library (Stack, Card, Text, Tag, Metric, Button, Form, Input, Select, SelectItem, Table, Col), built from the fixtures' `library.json` and given Excalidraw drawers in `test/fixture-library.ts`; the standard components reuse this package's drawers.

| Check | Result |
| --- | --- |
| Level 1, program cases (grammar, streaming, entry, evaluation, editing, errors, state, validation) | 59 / 59 pass |
| Level 1 again, drawn: every program case streamed chunk by chunk into the Excalidraw renderer. The tree it draws is compared to the expected `root`, and the canvas is checked: every text the expected tree shows (Text, Tag, Metric label and value, Button label, Card title, column labels and cells) is drawn, and each component is drawn as many times as the tree has it. The `editing/` cases draw the program, then stream `patch.oui` through `applyPatch` and compare the merged statements. | 58 / 58 pass |
| Level 2, interactions: clicks and typing on the drawn Button and Input, comparing host events, state and tool calls | 12 / 12 pass |

The level 1 runner is upstream's own runner, pointed at the published `@openuidev/lang-core` 1.3.0 that this package uses. The language is not reimplemented here. The drawn and interaction runs are this renderer's part.

## Tests

```bash
npm run typecheck   # tsc
npm test            # vitest: 155 tests (unit, layout, demo programs, conformance)
npm run test:e2e    # Playwright: 13 browser tests, screenshots into docs/screenshots
npm run build       # library to dist/ and demo to dist-demo/
```

The Playwright tests start the dev server themselves on `127.0.0.1:5303` (`PORT` changes the port). They use Playwright's own Chromium (`npx playwright install chromium` once); set `CHROME_PATH` to use another browser, e.g. `CHROME_PATH=/usr/bin/google-chrome`. They check:

- elements appear while streaming, and ids stay stable;
- the counter's buttons work;
- on the support desk:
  - select, switch and slider each rerun the query;
  - a button runs a mutation;
  - a streamed edit changes the answer, and the untouched filters keep their element ids and versions;
- the signup form:
  - shows validation errors;
  - accepts typing into drawn inputs;
  - works with radio, chips, checkboxes and a date;
  - opens a modal;
- edit mode keeps moved parts;
- resizing the frame lays the UI out again inside the new width;
- copies of the drawn UI (Ctrl+D) survive redraws;
- an answer with an unknown component shows the problem on the canvas;
- `.excalidraw` export works;
- the recorded live answer's filter works;
- the gallery's editable table and option cards work;
- the showcase's card blocks, images, carousel and icon buttons work.

`test/excalidraw.test.ts` checks the same things against a stand-in for the Excalidraw API, with no browser, plus frame resizing in and out and that each issue is listed once. `test/layout.test.ts` checks narrow layouts: four cards in a row at 420 px wrap onto more lines instead of splitting words, table cells at 300 px wrap at spaces or cut a word with an ellipsis, and code still breaks long tokens so nothing is hidden.

**Install check.** The package was also checked the way a user gets it: a `git archive` of the repo (the same files as the GitHub tarball), and then the GitHub tarball itself, installed with npm 12 into an empty app with React, Excalidraw and Vite; the README's `Canvas` snippet, copied as is, draws a counter and clicking its drawn button works; and `node -e 'import("openui-excalidraw")'` runs `openuiToExcalidrawFile` in plain Node.

## Demo

```bash
npm install
npm run dev          # http://127.0.0.1:5303 (PORT=... for another port)
```

**Replay mode** needs no key and makes no model call. It streams a saved program in random-sized chunks, the way a model would. The programs are:

| Program | What it shows |
| --- | --- |
| `support-desk` | `Query` with a tool, `@Filter`, `@Count`, `@Avg`, Select, Slider, SwitchGroup, Tabs, Table, BarChart, a `Mutation` and a Callout |
| `signup-form` | Every form field, validation rules and a Modal |
| `trip-planner` | Markdown, Steps, Accordion, ListBlock, a donut PieChart and `@OpenUrl` |
| `counter` | `$state` with `@Set` and `@Reset` in six lines |
| `gallery` | Line, radar, area, scatter, horizontal bar and radial charts; EntityList, EditableTable, CodeBlock and OptionCards |
| `live-crm` | A real answer from the Gateway, recorded during development |
| `showcase` | 20 of the 21 components no other program used: Snippet, Context, Composite and Visual card blocks and items, Text, BoldText, ImageText, ImageTextLarge, MetricIndicatorWithStrikethrough, Image, ImageBlock, ImageGallery, Carousel, Separator, Label and IconButton, with local SVG images. The 21st, `Slice`, is a data component that no chart in react-ui 0.20.3 takes as a prop, so no valid program shows it; on its own it draws as a short `category: value` note. |
| `broken-answer` | An answer with an unknown component and an undefined value: the rest draws, and the problems are listed on the canvas |

After **support-desk** finishes, **Stream an edit to this answer** streams a saved edit-mode reply (`demo/patches/support-desk.oui`: a new KPI card, the status column as tags, a new subtitle) into the drawn answer through `applyPatch`.

The Carousel follows react-ui: a row of same-height slide cards about 280 px wide, as many as fit. react-ui scrolls that row; on the canvas the arrows page through it.

Use the panel to pick a program and a speed. URL parameters also work, for recording: `/?program=support-desk&autoplay=1&speed=1`.

**Live mode** sends your prompt to the OpenUI Gateway through a small route in the Vite dev server (`demo/server/gateway.ts`):

- The model is `google/gemini-4-hydrogen-free`.
- The system prompt comes from this package's library.
- The key stays in the Node process. It is never sent to the browser or logged.
- Every live answer is saved to `demo/recorded/` so it can be replayed later. Restart the dev server to see new recordings in the picker.

```bash
cp .env.example .env   # then put your key in .env (gitignored)
npm run dev
# or: THESYS_API_KEY=... npm run dev
```

Get a key at https://console.thesys.dev/keys.

In use mode, clicks run the drawn UI. Untick it to get plain Excalidraw: select, move and restyle the drawn parts, then tick it again and keep clicking. **Export .excalidraw** downloads the canvas.

## Demo scenario (for a 60 to 90 second video)

Replay mode only, so there is no model call. Window size 1440 x 900.

1. Open `http://127.0.0.1:5303/?program=support-desk&autoplay=1&speed=1`. The support desk streams in piece by piece: header, filters, KPI cards, table. (about 15 s)
2. Click the **All regions** dropdown on the canvas, then **APAC**. The table and the KPI numbers redraw. (5 s)
3. Click the **Show closed** switch, then the right end of the **Older than** slider. The query reruns with the new filters. (5 s)
4. Click the **By status** tab. A hand-drawn bar chart appears. (3 s)
5. Click **Close tickets older than 5 days**. The mutation runs and a "Closed" callout appears. (4 s)
6. Untick **Use mode**. Drag the "Support desk" title somewhere else, change its color in Excalidraw's style panel, and draw an arrow from a KPI card to a note. Tick **Use mode** again and pick another region: the UI redraws and your edits stay. (15 s)
7. Pick **Signup form**, press **Stream it**, click **Create account**: the validation errors appear. Click the Name field and type a name. (12 s)
8. Pick **CRM (a recorded live answer)**, press **Stream it**, then use the stage filter. This is what the model returned for "A small CRM view: three KPI cards, a deals table and a stage filter". (10 s)
9. Pick **Support desk** again, press **Stream it**, then **Stream an edit to this answer**: the new KPI card and the tag column stream in, and everything else stays put. (8 s)
10. Press **Export .excalidraw** and open the file at excalidraw.com: the same drawing, as plain shapes. (5 s)

With Playwright, `e2e/demo.spec.ts` already performs steps 1 to 5 and 7 with the same clicks. Its helpers `play` and `clickDrawn` find drawn elements by text and click them on the canvas.

## Manual steps that need you

- **Live mode key.** Live mode needs `THESYS_API_KEY`, either in the environment or in `.env` in the repo (copy `.env.example`; keys at https://console.thesys.dev/keys). Replay mode and all the tests work without it. `npm run test:live` makes one real model call and is skipped otherwise.
- **Publishing to npm** is not done. `npm publish` would need your npm account; the package builds with `npm run build:lib`.
- **Hosting the demo** is not done. `npm run build:demo` writes a static site to `dist-demo/`, with the Excalidraw fonts copied in. A static host serves replay mode. Live mode needs the dev server, or the same route on your own server.

## Notes and limits

- Images are fetched from their `src` into Excalidraw files. Until one loads, or if it fails, a sketch placeholder with the alt text is drawn. Only the showcase program uses images, local SVGs in `demo/public/images`.
- Words are never split across lines. Text in a narrow box is drawn smaller first; a single word that still does not fit is cut with an ellipsis. Code is the exception: long tokens break by characters so nothing is hidden.
- A row of cards that do not wrap still wraps when each card would get narrower than 120 px.
- A streamed edit shows each statement as soon as its line ends with every bracket and string closed; the final merge uses the whole reply.
- Text in drawn fields is measured with the Excalidraw fonts once they load. The first frame before fonts load may be a few pixels off; it redraws when they arrive.
- `@excalidraw/excalidraw` 0.18 lists React 18 as a peer of some of its own dependencies. npm prints peer warnings with React 19, but it works.

## License

MIT. The conformance fixtures and the runner code ported from the OpenUI repository are MIT, from [thesysdev/openui](https://github.com/thesysdev/openui). The icons are from Heroicons (MIT).
