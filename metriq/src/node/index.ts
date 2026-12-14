import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { Metrics, MetricsImpl } from "../metrics";
import { PrometheusExporter, PrometheusExporterImpl } from "../exporters/prometheus-exporter";
import { PrometheusFormatterImpl } from "../exporters/prometheus-formatter";
import { NodeScrapeHandler, NodeScrapeHandlerImpl, NodeScrapeResult } from "./scrape-handler";

export type NodeRequestHandler = (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => void;

export const prometheusExporter = (metrics: Metrics): PrometheusExporter => {
    if (!(metrics instanceof MetricsImpl)) {
        throw new Error("Metrics must be an instance of MetricsImpl");
    }
    const formatter = new PrometheusFormatterImpl(metrics);
    return new PrometheusExporterImpl(metrics, formatter);
};

export const scrapeHandler = (metrics: Metrics): NodeScrapeHandler => {
    if (!(metrics instanceof MetricsImpl)) {
        throw new Error("Metrics must be an instance of MetricsImpl");
    }
    return new NodeScrapeHandlerImpl(metrics);
};

export const prometheus = (metrics: Metrics): NodeRequestHandler => {
    const handler = scrapeHandler(metrics);
    return (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => {
        const { contentType, stream } = handler.scrape(req.headers.accept);
        res.setHeader("Content-Type", contentType);
        pipeline(stream, res).catch((err) => {
            if (next) {
                next(err);
                return;
            }
            if (!res.headersSent) {
                res.statusCode = 500;
            }
            if (!res.writableEnded) {
                res.end();
            }
        });
    };
};

export { PrometheusExporter };
export { NodeScrapeHandler, NodeScrapeResult };
export type { NodeScrapeHandler as ScrapeHandler, NodeScrapeResult as ScrapeResult };
