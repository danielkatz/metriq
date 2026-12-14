import type { MetricSource } from "../collection";
import { MetricsFormatter } from "../exporters/metrics-formatter";
import { PrometheusFormatterImpl } from "../exporters/prometheus-formatter";
import { OpenMetricsFormatterImpl } from "../exporters/openmetrics-formatter";
import { WebPrometheusExporterImpl } from "../exporters/web-exporter";
import { negotiateFormat, OPENMETRICS_CONTENT_TYPE } from "../exporters/content-negotiation";

export interface ScrapeResult {
    contentType: string;
    stream: ReadableStream<Uint8Array>;
}

export interface ScrapeHandler {
    scrape(acceptHeader?: string | null): ScrapeResult;
}

export type FetchHandler = (request?: Request) => Response;

export class WebScrapeHandlerImpl implements ScrapeHandler {
    private readonly metrics: MetricSource;
    private readonly prometheusFormatter: MetricsFormatter;
    private readonly openMetricsFormatter: MetricsFormatter;

    constructor(metrics: MetricSource) {
        this.metrics = metrics;
        this.prometheusFormatter = new PrometheusFormatterImpl(metrics);
        this.openMetricsFormatter = new OpenMetricsFormatterImpl(metrics);
    }

    public scrape(acceptHeader?: string | null): ScrapeResult {
        const contentType = negotiateFormat(acceptHeader);
        const formatter =
            contentType === OPENMETRICS_CONTENT_TYPE ? this.openMetricsFormatter : this.prometheusFormatter;
        const exporter = new WebPrometheusExporterImpl(this.metrics, formatter, contentType);
        const stream = exporter.generateStream();
        return { contentType, stream };
    }
}
