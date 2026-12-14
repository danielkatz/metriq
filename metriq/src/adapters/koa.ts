import type { Context, Middleware } from "koa";
import type { Metrics } from "../metrics";
import { scrapeHandler } from "../node";

export const prometheus = (metrics: Metrics): Middleware => {
    const handler = scrapeHandler(metrics);
    return (ctx: Context) => {
        const { contentType, stream } = handler.scrape(ctx.get("accept"));
        ctx.type = contentType;
        ctx.body = stream;
    };
};
