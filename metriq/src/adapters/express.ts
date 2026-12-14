import type { MetricSource } from "../collection";
import { pipeline } from "node:stream/promises";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import { scrapeHandler } from "../node";

export const prometheus = (metrics: MetricSource): RequestHandler => {
    const handler = scrapeHandler(metrics);
    return (req: Request, res: Response, next: NextFunction) => {
        const { contentType, stream } = handler.scrape(req.headers.accept);
        res.setHeader("Content-Type", contentType);
        pipeline(stream, res).catch(next);
    };
};
