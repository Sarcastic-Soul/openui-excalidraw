/** Compact number labels: 1200 -> 1.2k. */
export declare function formatNumber(n: number): string;
/** Round axis bounds and a step that gives about `count` ticks. */
export declare function niceScale(min: number, max: number, count?: number): {
    min: number;
    max: number;
    step: number;
};
export declare const BarChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const HorizontalBarChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const LineChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const AreaChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const RadarChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const PieChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const RadialChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const SingleStackedBarChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const ScatterChart: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Series: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Slice: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Point: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const ScatterSeries: import("../index.js").ComponentDrawer<Record<string, any>>;
