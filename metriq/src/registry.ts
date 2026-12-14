import type { CollectedMetric } from "./collection";
import type { InternalMetrics } from "./internal-metrics";
import { InstrumentContext, InstrumentOptions } from "./instruments/instrument";
import { CounterImpl } from "./instruments/counter";
import { Metrics } from "./metrics";
import { GaugeImpl } from "./instruments/gauge";
import { HistogramImpl, HistogramOptions } from "./instruments/histogram";
import { SummaryImpl, SummaryOptions } from "./instruments/summary";
import { Labels } from "./types";
import { InstrumentFactory } from "./instruments/factory";

export type RegistryOptions = {
    defaultTtl?: number;
    commonPrefix?: string;
    commonLabels?: Record<string, string>;
};

const suffixes = {
    counter: ["_total"],
    gauge: [],
    histogram: ["_bucket", "_sum", "_count"],
    summary: ["_sum", "_count"],
} as const;

export interface Registry extends InstrumentFactory {
    readonly owner: Metrics;
}

export class RegistryImpl implements Registry {
    public readonly context: InstrumentContext;
    private readonly instruments: CollectedMetric[] = [];

    constructor(
        public readonly owner: Metrics,
        private readonly options: RegistryOptions,
        private readonly names: Set<string>,
        private readonly observer: InternalMetrics,
    ) {
        this.context = { registry: this, observer, now: () => Date.now() };
    }

    private register<I extends CollectedMetric, O extends InstrumentOptions>(
        name: string,
        options: Partial<O> = {},
        create: (fullName: string, options: Partial<O>) => I,
    ): I {
        const fullName = (this.options.commonPrefix ?? "") + name;
        const instrument = create(fullName, {
            ttl: this.options.defaultTtl,
            commonLabels: this.options.commonLabels,
            ...options,
        });
        // Check both wire formats before committing any names.
        const names = [fullName, ...suffixes[instrument.kind].map((suffix) => fullName + suffix)];
        for (const candidate of names) {
            if (this.names.has(candidate)) {
                throw new Error(`Instrument with name "${candidate}" already exists`);
            }
        }
        for (const candidate of names) this.names.add(candidate);
        this.instruments.push(instrument);
        this.observer.onInstrumentAdded();
        return instrument;
    }

    public createCounter<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<InstrumentOptions>,
    ): CounterImpl<T> {
        return this.register(
            name,
            options,
            (fullName, merged) => new CounterImpl<T>(fullName, description, this.context, merged),
        );
    }

    public createGauge<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<InstrumentOptions>,
    ): GaugeImpl<T> {
        return this.register(
            name,
            options,
            (fullName, merged) => new GaugeImpl<T>(fullName, description, this.context, merged),
        );
    }

    public createHistogram<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<HistogramOptions>,
    ): HistogramImpl<T> {
        return this.register(
            name,
            options,
            (fullName, merged) => new HistogramImpl<T>(fullName, description, this.context, merged),
        );
    }

    public createSummary<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<SummaryOptions>,
    ): SummaryImpl<T> {
        return this.register(
            name,
            options,
            (fullName, merged) => new SummaryImpl<T>(fullName, description, this.context, merged),
        );
    }

    public getInstruments(): readonly CollectedMetric[] {
        return this.instruments;
    }
}
