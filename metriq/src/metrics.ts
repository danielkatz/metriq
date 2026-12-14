import type { MetricSource, CollectedMetric } from "./collection";
import { InstrumentOptions } from "./instruments/instrument";
import { Registry, RegistryImpl, RegistryOptions } from "./registry";
import { CounterImpl } from "./instruments/counter";
import { GaugeImpl } from "./instruments/gauge";
import { HistogramImpl, HistogramOptions } from "./instruments/histogram";
import { SummaryImpl, SummaryOptions } from "./instruments/summary";
import { InternalMetrics, InternalMetricsImpl, InternalMetricsNoop } from "./internal-metrics";
import { Labels } from "./types";
import { InstrumentFactory } from "./instruments/factory";

export type MetricsOptions = {
    defaultTtl?: number;
    commonPrefix?: string;
    commonLabels?: Record<string, string>;
    enableInternalMetrics?: boolean;
};

export type CollectCallback = () => void | Promise<void>;

const DEFAULT_OPTIONS: MetricsOptions = {
    enableInternalMetrics: true,
};

export interface Metrics extends InstrumentFactory, MetricSource {
    readonly defaultRegistry: Registry;

    createRegistry(options?: Partial<RegistryOptions>): Registry;

    addCollectCallback(callback: CollectCallback): () => void;
    removeCollectCallback(callback: CollectCallback): void;
}

export class MetricsImpl implements Metrics {
    private readonly registries = new Set<RegistryImpl>();
    private readonly collectCallbacks = new Set<CollectCallback>();
    private readonly names = new Set<string>();

    public readonly options: Readonly<MetricsOptions>;
    public readonly defaultRegistry: RegistryImpl;
    public readonly internalMetrics: InternalMetrics;

    constructor(options?: Partial<MetricsOptions>) {
        this.options = Object.freeze({ ...DEFAULT_OPTIONS, ...options });
        // Internal instruments never observe their own writes.
        const noop = new InternalMetricsNoop();
        if (this.options.enableInternalMetrics) {
            const meta = new RegistryImpl(this, {}, this.names, noop);
            const scrapes = new RegistryImpl(this, this.options, this.names, noop);
            this.internalMetrics = new InternalMetricsImpl(meta, scrapes);
            this.defaultRegistry = this.createRegistry();
            this.registries.add(meta);
            this.registries.add(scrapes);
        } else {
            this.internalMetrics = noop;
            this.defaultRegistry = this.createRegistry();
        }
    }

    public createRegistry(options?: RegistryOptions): RegistryImpl {
        const merged: RegistryOptions = {
            defaultTtl: this.options.defaultTtl,
            commonPrefix: this.options.commonPrefix,
            commonLabels: this.options.commonLabels,
            ...options,
        };
        const registry = new RegistryImpl(this, merged, this.names, this.internalMetrics);
        this.registries.add(registry);
        return registry;
    }

    public createCounter<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<InstrumentOptions>,
    ): CounterImpl<T> {
        return this.defaultRegistry.createCounter(name, description, options);
    }

    public createGauge<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<InstrumentOptions>,
    ): GaugeImpl<T> {
        return this.defaultRegistry.createGauge(name, description, options);
    }

    public createHistogram<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<HistogramOptions>,
    ): HistogramImpl<T> {
        return this.defaultRegistry.createHistogram(name, description, options);
    }

    public createSummary<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<SummaryOptions>,
    ): SummaryImpl<T> {
        return this.defaultRegistry.createSummary(name, description, options);
    }

    public addCollectCallback(callback: CollectCallback): () => void {
        this.collectCallbacks.add(callback);
        return () => this.removeCollectCallback(callback);
    }

    public removeCollectCallback(callback: CollectCallback): void {
        this.collectCallbacks.delete(callback);
    }

    public onScrape(bytes: number, durationSeconds: number): void {
        this.internalMetrics.onScrape(bytes, durationSeconds);
    }

    public async *collect(): AsyncGenerator<CollectedMetric> {
        for (const callback of this.collectCallbacks) {
            await Promise.resolve(callback());
        }

        for (const registry of this.registries.values()) {
            for (const instrument of registry.getInstruments()) {
                yield instrument;
            }
        }
    }
}
