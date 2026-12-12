import * as z from "zod/v4";
/** Props schema of every component in the standard OpenUI library, by name. */
export declare const S: Record<string, z.ZodObject<any>>;
/** Name, description and props of each standard component, in library order. */
export declare const standardComponentSchemas: {
    name: string;
    description: string;
    props: z.ZodObject<any>;
}[];
