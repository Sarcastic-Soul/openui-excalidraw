import { type Draw } from "../core/draw.js";
export declare const Stack: import("../index.js").ComponentDrawer<Record<string, any>>;
/** A rounded, sketched panel around a column of children. */
export declare function panel(d: Draw, part: string, box: {
    x: number;
    y: number;
    width: number;
}, variant: string | undefined, inner: (box: {
    x: number;
    y: number;
    width: number;
}) => {
    height: number;
}, pad?: number): {
    width: number;
    height: number;
};
export declare const Card: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const CardHeader: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Separator: import("../index.js").ComponentDrawer<Record<string, any>>;
/** Tabs: a row of tab labels; clicking one shows its content. */
export declare const Tabs: import("../index.js").ComponentDrawer<Record<string, any>>;
/** TabItem outside Tabs: just its content. */
export declare const TabItem: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Accordion: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const AccordionItem: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Steps: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const StepsItem: import("../index.js").ComponentDrawer<Record<string, any>>;
/** Shows a page of items with previous / next arrows. `drawItem` defaults to drawing a child. */
export declare function paged<T>(d: Draw, box: {
    x: number;
    y: number;
    width: number;
}, items: T[], itemWidth?: number, gap?: number, drawItem?: (item: T, box: {
    x: number;
    y: number;
    width: number;
}) => {
    height: number;
}): {
    width: number;
    height: number;
};
/**
 * Carousel, as in react-ui: a row of same-height slide cards about 280 px wide, as many as fit;
 * react-ui scrolls the row, here the arrows page through it.
 */
export declare const Carousel: import("../index.js").ComponentDrawer<Record<string, any>>;
/** Modal: drawn over everything when its $binding is true; the x closes it. */
export declare const Modal: import("../index.js").ComponentDrawer<Record<string, any>>;
