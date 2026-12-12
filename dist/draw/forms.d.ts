import { type Draw } from "../core/draw.js";
export declare const Form: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const FormControl: import("../index.js").ComponentDrawer<Record<string, any>>;
/** A drawn text box bound to a form field or `$binding`. Exported for custom libraries. */
export declare function textField(d: Draw, p: Record<string, any>, box: {
    x: number;
    y: number;
    width: number;
}, multiline: boolean, componentType?: string): {
    width: number;
    height: number;
};
export declare const Input: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const TextArea: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const DatePicker: import("../index.js").ComponentDrawer<Record<string, any>>;
/** Select: click to open a drawn option list, click an option to choose it. */
export declare const Select: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const SelectItem: import("../index.js").ComponentDrawer<Record<string, any>>;
/** Slider: click or drag on the track. */
export declare const Slider: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const CheckBoxGroup: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const CheckBoxItem: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const RadioGroup: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const RadioItem: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const SwitchGroup: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const SwitchItem: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Chips: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const ChipItem: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const OptionCards: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const OptionCard: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Button: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const Buttons: import("../index.js").ComponentDrawer<Record<string, any>>;
export declare const IconButton: import("../index.js").ComponentDrawer<Record<string, any>>;
