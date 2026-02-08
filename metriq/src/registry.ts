import { Instrument, InstrumentImpl, InstrumentOptions } from "./instruments/instrument";
import { CounterImpl } from "./instruments/counter";
import { MetricsImpl } from "./metrics";
import { GaugeImpl } from "./instruments/gauge";
import { HistogramImpl, HistogramOptions } from "./instruments/histogram";
import { Labels } from "./types";
import { InstrumentFactory } from "./instruments/factory";

export type RegistryOptions = {
    defaultTtl?: number;
    commonPrefix?: string;
    commonLabels?: Record<string, string>;
};

const DEFAULT_OPTIONS: RegistryOptions = {};

export interface Registry extends InstrumentFactory {
    readonly commonLabels: Readonly<Record<string, string>>;

    register(instrument: Instrument): void;
}

export class RegistryImpl implements Registry {
    private _owner: MetricsImpl | undefined;
    private _options: RegistryOptions;
    private readonly instruments: Map<string, InstrumentImpl> = new Map();

    constructor(options?: RegistryOptions) {
        this._options = { ...DEFAULT_OPTIONS, ...options };
    }

    public get commonLabels(): Readonly<Record<string, string>> {
        return this._options.commonLabels ?? {};
    }

    public applyDefaults(rootOptions: { defaultTtl?: number; commonPrefix?: string; commonLabels?: Record<string, string> }): void {
        const inheritPrefix = rootOptions.commonPrefix !== undefined && this._options.commonPrefix === undefined
            ? rootOptions.commonPrefix : undefined;
        const inheritTtl = rootOptions.defaultTtl !== undefined && this._options.defaultTtl === undefined
            ? rootOptions.defaultTtl : undefined;

        if (inheritPrefix || inheritTtl !== undefined) {
            const entries = [...this.instruments.entries()];
            for (const [oldName, instrument] of entries) {
                instrument.applyDefaults({ commonPrefix: inheritPrefix, ttl: inheritTtl });
                if (inheritPrefix) {
                    this.instruments.delete(oldName);
                    this.instruments.set(instrument.name, instrument);
                }
            }
        }

        if (inheritPrefix !== undefined) {
            this._options.commonPrefix = inheritPrefix;
        }
        if (inheritTtl !== undefined) {
            this._options.defaultTtl = inheritTtl;
        }
        if (rootOptions.commonLabels !== undefined && this._options.commonLabels === undefined) {
            this._options.commonLabels = { ...rootOptions.commonLabels };
        }
    }

    public setOwner(owner: MetricsImpl): void {
        if (this._owner) {
            throw new Error("Registry is already attached to a Metrics root");
        }
        this._owner = owner;

        for (const instrument of this.instruments.values()) {
            instrument.setInternalMetrics(owner.internalMetrics);
            owner.internalMetrics.onInstrumentAdded();
        }
    }

    public register(instrument: Instrument): void {
        if (!(instrument instanceof InstrumentImpl)) {
            throw new Error("Instrument must be an instance of InstrumentImpl");
        }

        instrument.applyDefaults({
            commonPrefix: this._options.commonPrefix,
            ttl: this._options.defaultTtl,
        });

        if (this.instruments.has(instrument.name)) {
            throw new Error(`Instrument with name "${instrument.name}" already exists in this registry`);
        }

        if (this._owner?.hasInstrumentName(instrument.name)) {
            throw new Error(`Instrument with name "${instrument.name}" already exists`);
        }

        instrument.markRegistered(this._owner?.internalMetrics);
        this.instruments.set(instrument.name, instrument);
        this._owner?.internalMetrics.onInstrumentAdded();
    }

    public createCounter<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<InstrumentOptions>,
    ): CounterImpl<T> {
        const counter = new CounterImpl<T>(name, description, options);
        this.register(counter);
        return counter;
    }

    public createGauge<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<InstrumentOptions>,
    ): GaugeImpl<T> {
        const gauge = new GaugeImpl<T>(name, description, options);
        this.register(gauge);
        return gauge;
    }

    public createHistogram<T extends Labels = Labels>(
        name: string,
        description: string,
        options?: Partial<HistogramOptions>,
    ): HistogramImpl<T> {
        const histogram = new HistogramImpl<T>(name, description, options);
        this.register(histogram);
        return histogram;
    }

    public hasInstrumentName(name: string): boolean {
        return this.instruments.has(name);
    }

    public getInstruments(): IterableIterator<InstrumentImpl> {
        return this.instruments.values();
    }

    public getInstrumentsCount(): number {
        return this.instruments.size;
    }
}
