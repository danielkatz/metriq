import { Counter } from "./instruments/counter";
import { Gauge, GaugeImpl } from "./instruments/gauge";
import { RegistryImpl } from "./registry";

export interface InternalMetrics {
    onInstrumentAdded(): void;
    onInstrumentRemoved(): void;
    onTimeseriesAdded(instrumentName: string, componentCount: number): void;
    onTimeseriesRemoved(instrumentName: string, instrumentCount: number, componentCount: number): void;

    onScrape(bytesSent: number, durationSeconds: number): void;
}

type MetricLabels = {
    instrument: string;
};

export class InternalMetricsImpl implements InternalMetrics {
    public readonly metricGauge: GaugeImpl;
    public readonly timeseriesGauge: GaugeImpl<MetricLabels>;
    public readonly sampleGauge: GaugeImpl<MetricLabels>;

    public readonly scrapeBytesGauge: Gauge;
    public readonly scrapeDurationGauge: Gauge;
    public readonly scrapeCount: Counter;

    constructor(registry: RegistryImpl, scrapeRegistry: RegistryImpl) {
        this.sampleGauge = registry.createGauge<MetricLabels>(
            "metriq_samples_count",
            "Current number of samples registered",
        );
        this.timeseriesGauge = registry.createGauge<MetricLabels>(
            "metriq_timeseries_count",
            "Current number of timeseries registered",
        );
        this.metricGauge = registry.createGauge("metriq_metrics_count", "Current number of metrics registered");
        this.metricGauge.increment(registry.getInstruments().length);

        this.scrapeCount = scrapeRegistry.createCounter("metriq_scrapes_total", "Number of scrapes since startup");
        this.scrapeBytesGauge = scrapeRegistry.createGauge(
            "metriq_last_scrape_bytes",
            "Bytes returned during last scrape",
        );
        this.scrapeDurationGauge = scrapeRegistry.createGauge(
            "metriq_last_scrape_duration_seconds",
            "Duration of last scrape in seconds",
        );
    }

    public onInstrumentAdded() {
        this.metricGauge.increment();
    }

    public onInstrumentRemoved() {
        this.metricGauge.decrement();
    }

    public onTimeseriesAdded(instrumentName: string, componentCount: number) {
        this.timeseriesGauge.increment({ instrument: instrumentName });
        this.sampleGauge.increment({ instrument: instrumentName }, componentCount);
    }

    public onTimeseriesRemoved(instrumentName: string, instrumentCount: number, componentCount: number) {
        this.timeseriesGauge.decrement({ instrument: instrumentName }, instrumentCount);
        this.sampleGauge.decrement({ instrument: instrumentName }, componentCount * instrumentCount);
    }

    public onScrape(bytesSent: number, durationSeconds: number) {
        this.scrapeCount.increment();
        this.scrapeBytesGauge.set(bytesSent);
        this.scrapeDurationGauge.set(durationSeconds);
    }
}

export class InternalMetricsNoop implements InternalMetrics {
    public onInstrumentAdded() {}
    public onInstrumentRemoved() {}
    public onTimeseriesAdded() {}
    public onTimeseriesRemoved() {}
    public onScrape() {}
}
