import type { Context, Handler } from "hono";
import type { Metrics } from "../metrics";
import { prometheus as createFetchHandler } from "../index";

export const prometheus = (metrics: Metrics): Handler => {
    const handler = createFetchHandler(metrics);
    return (c: Context) => handler(c.req.raw);
};
