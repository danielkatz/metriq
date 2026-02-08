import { PrometheusExporter, PrometheusExporterImpl } from "./exporters/prometheus-exporter";
import { PrometheusFormatterImpl } from "./exporters/prometheus-formatter";
import { Metrics, MetricsImpl, MetricsOptions } from "./metrics";
import { RegistryImpl, RegistryOptions } from "./registry";
import { ScrapeHandler, ScrapeHandlerImpl } from "./scrape-handler";
import { CounterImpl } from "./instruments/counter";
import { GaugeImpl } from "./instruments/gauge";
import { HistogramImpl, HistogramOptions } from "./instruments/histogram";
import { InstrumentOptions } from "./instruments/instrument";
import { Labels } from "./types";
import { Counter } from "./instruments/counter";
import { Gauge } from "./instruments/gauge";
import { Histogram } from "./instruments/histogram";
import { Registry } from "./registry";

export const metriq = (options?: Partial<MetricsOptions>): Metrics => {
    return new MetricsImpl(options);
};

export const prometheusExporter = (metrics: Metrics): PrometheusExporter => {
    if (!(metrics instanceof MetricsImpl)) {
        throw new Error("Metrics must be an instance of MetricsImpl");
    }
    const formatter = new PrometheusFormatterImpl(metrics);
    return new PrometheusExporterImpl(metrics, formatter);
};

export const scrapeHandler = (metrics: Metrics): ScrapeHandler => {
    if (!(metrics instanceof MetricsImpl)) {
        throw new Error("Metrics must be an instance of MetricsImpl");
    }
    return new ScrapeHandlerImpl(metrics);
};

export function createCounter<T extends Labels = Labels>(
    name: string,
    description: string,
    options?: Partial<InstrumentOptions>,
): Counter<T> {
    return new CounterImpl<T>(name, description, options);
}

export function createGauge<T extends Labels = Labels>(
    name: string,
    description: string,
    options?: Partial<InstrumentOptions>,
): Gauge<T> {
    return new GaugeImpl<T>(name, description, options);
}

export function createHistogram<T extends Labels = Labels>(
    name: string,
    description: string,
    options?: Partial<HistogramOptions>,
): Histogram<T> {
    return new HistogramImpl<T>(name, description, options);
}

export function createRegistry(options?: Partial<RegistryOptions>): Registry {
    return new RegistryImpl(options);
}

export { Labels, RequiredLabels } from "./types";
export { Metrics, MetricsOptions } from "./metrics";
export { Registry, RegistryOptions } from "./registry";
export { InstrumentOptions } from "./instruments/instrument";
export { Counter } from "./instruments/counter";
export { Gauge } from "./instruments/gauge";
export { Histogram, HistogramOptions, HistogramDebugValue } from "./instruments/histogram";
export { PrometheusExporter } from "./exporters/prometheus-exporter";
export { MetricsFormatter } from "./exporters/metrics-formatter";
export { ScrapeHandler, ScrapeResult } from "./scrape-handler";
