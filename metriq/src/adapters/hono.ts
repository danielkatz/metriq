import type { MetricSource } from "../collection";
import type { Context, Handler } from "hono";
import { prometheus as createFetchHandler } from "../index";

export const prometheus = (metrics: MetricSource): Handler => {
    const handler = createFetchHandler(metrics);
    return (c: Context) => handler(c.req.raw);
};
