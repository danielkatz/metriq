import type { MetricSource } from "./collection";
import { Metrics, MetricsImpl, MetricsOptions } from "./metrics";
import { FetchHandler, ScrapeHandler, ScrapeResult, WebScrapeHandlerImpl } from "./web/scrape-handler";

export const metriq = (options?: Partial<MetricsOptions>): Metrics => {
    return new MetricsImpl(options);
};

export const scrapeHandler = (metrics: MetricSource): ScrapeHandler => {
    return new WebScrapeHandlerImpl(metrics);
};

export const prometheus = (metrics: MetricSource): FetchHandler => {
    const handler = scrapeHandler(metrics);
    return (request?: Request): Response => {
        const { contentType, stream } = handler.scrape(request?.headers.get("accept"));
        return new Response(stream, {
            status: 200,
            headers: {
                "Content-Type": contentType,
            },
        });
    };
};

export type { Labels, RequiredLabels, IncrementArgs, ObservationArgs, LabelArgs } from "./types";
export { Metrics, MetricsOptions, CollectCallback } from "./metrics";
export { Registry, RegistryOptions } from "./registry";
export { InstrumentOptions } from "./instruments/instrument";
export { Counter } from "./instruments/counter";
export { Gauge } from "./instruments/gauge";
export { Histogram, HistogramOptions, HistogramDebugValue } from "./instruments/histogram";
export { Summary, SummaryOptions, SummaryDebugValue } from "./instruments/summary";
export { MetricsFormatter } from "./exporters/metrics-formatter";
export { WebPrometheusExporter } from "./exporters/web-exporter";
export { PROMETHEUS_CONTENT_TYPE, OPENMETRICS_CONTENT_TYPE } from "./exporters/content-negotiation";
export { ScrapeHandler, ScrapeResult, FetchHandler };
export type {
    MetricSource,
    MetricPoint,
    MetricFamily,
    CollectedMetric,
    HistogramValue,
    SummaryValue,
} from "./collection";
export type { InstrumentFactory } from "./instruments/factory";
export type { Instrument } from "./instruments/instrument";
