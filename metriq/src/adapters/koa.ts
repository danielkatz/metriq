import type { MetricSource } from "../collection";
import type { Context, Middleware } from "koa";
import { scrapeHandler } from "../node";

export const prometheus = (metrics: MetricSource): Middleware => {
    const handler = scrapeHandler(metrics);
    return (ctx: Context) => {
        const { contentType, stream } = handler.scrape(ctx.get("accept"));
        ctx.type = contentType;
        ctx.body = stream;
    };
};
