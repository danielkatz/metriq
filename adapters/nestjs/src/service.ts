import { Injectable, StreamableFile } from "@nestjs/common";
import { Metrics } from "metriq";
import { NodeScrapeHandler, scrapeHandler } from "metriq/node";
import { InjectMetriq } from "./decorators";

@Injectable()
export class MetricsService {
    private readonly handler: NodeScrapeHandler;

    constructor(@InjectMetriq() private readonly metrics: Metrics) {
        this.handler = scrapeHandler(this.metrics);
    }

    getMetrics(acceptHeader?: string): StreamableFile {
        const { contentType, stream } = this.handler.scrape(acceptHeader);
        return new StreamableFile(stream, { type: contentType });
    }
}
