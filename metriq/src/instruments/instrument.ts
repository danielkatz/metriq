import { InternalMetrics } from "../internal-metrics";
import { Registry } from "../registry";
import { Labels, LabelArgs } from "../types";
import { generateKey } from "../utils";

export type ValueUpdater<TValue> = (value: TValue | undefined) => TValue;

export type InstrumentOptions = {
    ttl?: number;
    commonLabels?: Record<string, string>;
};

export type InstrumentValue<TValue> = {
    labels: Readonly<Labels>;
    expireAt?: number;
    value: TValue;
};

export const EMPTY_LABELS: Labels = Object.freeze({});

export interface InstrumentContext {
    readonly registry: Registry;
    readonly now: () => number;
    readonly observer: Pick<InternalMetrics, "onTimeseriesAdded" | "onTimeseriesRemoved">;
}

export interface Instrument<T extends Labels = Labels> {
    readonly name: string;
    readonly description: string;
    readonly registry: Registry;

    remove(...args: LabelArgs<T>): void;
    removeAll(): void;
}

export abstract class InstrumentImpl<TValue = unknown> implements Instrument {
    public readonly options: Readonly<InstrumentOptions>;

    private readonly values: Map<string, InstrumentValue<TValue>> = new Map();
    public readonly registry: Registry;
    protected componentsCount: number = 1;

    constructor(
        public readonly name: string,
        public readonly description: string,
        private readonly context: InstrumentContext,
        options?: InstrumentOptions,
    ) {
        this.options = options ?? {};

        this.registry = context.registry;
        if (options?.commonLabels) {
            const commonLabels = Object.freeze({ ...options.commonLabels });
            this.validateLabels(commonLabels);
            this.options = { ...options, commonLabels };
        }
    }

    public updateValue(labels: Labels, updater: ValueUpdater<TValue>): void {
        if (labels !== EMPTY_LABELS) this.validateLabels(labels);

        const key = this.key(labels);

        let instrumentValue = this.getInstrumentValueWithTTL(key);

        const newValue = updater(instrumentValue?.value);

        if (instrumentValue === undefined) {
            instrumentValue = {
                labels: Object.freeze({ ...this.options.commonLabels, ...labels }),
                value: newValue,
            };
            this.values.set(key, instrumentValue);
            this.context.observer.onTimeseriesAdded(this.name, this.componentsCount);
        } else {
            instrumentValue.value = newValue;
        }

        if (this.options.ttl) {
            instrumentValue.expireAt = this.context.now() + this.options.ttl;
        }
    }

    private key(labels: Labels): string {
        return labels === EMPTY_LABELS ? "" : generateKey(labels, this.options.commonLabels);
    }

    public getValue(labels: Labels): TValue | undefined {
        const key = this.key(labels);
        return this.getInstrumentValueWithTTL(key)?.value;
    }

    public remove(labels: Labels = EMPTY_LABELS): void {
        const key = this.key(labels);
        this.removeValue(key);
    }

    public removeAll(): void {
        const instrumentCount = this.getInstrumentValueCount();
        this.values.clear();
        this.context.observer.onTimeseriesRemoved(this.name, instrumentCount, this.componentsCount);
    }

    private removeValue(key: string): void {
        if (this.values.delete(key)) {
            this.context.observer.onTimeseriesRemoved(this.name, 1, this.componentsCount);
        }
    }

    private getInstrumentValueWithTTL(key: string): InstrumentValue<TValue> | undefined {
        const point = this.values.get(key);
        if (point?.expireAt !== undefined && point.expireAt <= this.context.now()) {
            this.removeValue(key);
            return undefined;
        }
        return point;
    }

    public getInstrumentValues(): IterableIterator<InstrumentValue<TValue>> {
        return this.options.ttl ? this.liveValues(this.context.now()) : this.values.values();
    }

    private *liveValues(now: number): Generator<InstrumentValue<TValue>> {
        for (const [key, point] of this.values) {
            if (point.expireAt !== undefined && point.expireAt <= now) {
                this.removeValue(key);
            } else {
                yield point;
            }
        }
    }

    protected validateLabels(labels: Labels): void {
        if ("__name__" in labels) {
            throw new Error("Label __name__ is reserved");
        }
    }

    public getInstrumentValueCount(): number {
        return this.values.size;
    }
}

export abstract class ScalarInstrument extends InstrumentImpl<number> {
    public *points() {
        // A consumer can retain a point without observing later writes to the series.
        for (const { labels, value } of this.getInstrumentValues()) {
            yield { labels, value };
        }
    }

    public getDebugValue(labels: Labels = EMPTY_LABELS): number | undefined {
        return this.getValue(labels);
    }
}
