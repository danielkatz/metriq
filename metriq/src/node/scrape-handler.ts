import type { MetricSource } from "../collection";
import { Readable } from "node:stream";
import { PrometheusExporterImpl } from "../exporters/prometheus-exporter";
import { PrometheusFormatterImpl } from "../exporters/prometheus-formatter";
import { OpenMetricsFormatterImpl } from "../exporters/openmetrics-formatter";
import { MetricsFormatter } from "../exporters/metrics-formatter";
import { negotiateFormat, OPENMETRICS_CONTENT_TYPE } from "../exporters/content-negotiation";

export interface NodeScrapeResult {
    contentType: string;
    stream: Readable;
}

export interface NodeScrapeHandler {
    scrape(acceptHeader?: string): NodeScrapeResult;
}

export class NodeScrapeHandlerImpl implements NodeScrapeHandler {
    private readonly metrics: MetricSource;
    private readonly prometheusFormatter: MetricsFormatter;
    private readonly openMetricsFormatter: MetricsFormatter;

    constructor(metrics: MetricSource) {
        this.metrics = metrics;
        this.prometheusFormatter = new PrometheusFormatterImpl(metrics);
        this.openMetricsFormatter = new OpenMetricsFormatterImpl(metrics);
    }

    public scrape(acceptHeader?: string): NodeScrapeResult {
        const contentType = negotiateFormat(acceptHeader);
        const formatter =
            contentType === OPENMETRICS_CONTENT_TYPE ? this.openMetricsFormatter : this.prometheusFormatter;
        const exporter = new PrometheusExporterImpl(this.metrics, formatter, contentType);
        const stream = exporter.generateStream();
        return { contentType, stream };
    }
}
