import type { InternalMetrics } from "../internal-metrics";
import { Labels } from "../types";
import { generateKey } from "../utils";

export type ValueUpdater<TValue> = (value: TValue | undefined) => TValue;

export type InstrumentOptions = {
    ttl?: number;
};

export type InstrumentValue<TValue> = {
    labels: Readonly<Labels>;
    expireAt?: number;
    value: TValue;
};

export interface Instrument {
    readonly name: string;
    readonly description: string;

    remove(labels: Labels): void;
    removeAll(): void;
}

export abstract class InstrumentImpl<TValue = unknown> implements Instrument {
    public readonly options: Readonly<InstrumentOptions>;

    private readonly values: Map<string, InstrumentValue<TValue>> = new Map();
    private internalMetrics?: InternalMetrics;
    private registered = false;
    private _name: string;
    protected componentsCount: number = 1;

    constructor(
        name: string,
        public readonly description: string,
        options?: InstrumentOptions,
    ) {
        this._name = name;
        this.options = { ...options };
    }

    public get name(): string {
        return this._name;
    }

    public applyDefaults(defaults: { commonPrefix?: string; ttl?: number }): void {
        if (defaults.commonPrefix) {
            this._name = defaults.commonPrefix + this._name;
        }

        if (defaults.ttl !== undefined && this.options.ttl === undefined) {
            (this.options as InstrumentOptions).ttl = defaults.ttl;
        }
    }

    public markRegistered(internalMetrics?: InternalMetrics): void {
        if (this.registered) {
            throw new Error(`Instrument "${this._name}" is already registered`);
        }
        this.registered = true;
        if (internalMetrics) {
            this.internalMetrics = internalMetrics;
        }
    }

    public setInternalMetrics(internalMetrics: InternalMetrics): void {
        this.internalMetrics = internalMetrics;
    }

    public get isRegistered(): boolean {
        return this.registered;
    }

    public updateValue(labels: Labels, updater: ValueUpdater<TValue>): void {
        this.validateLabels(labels);

        const key = generateKey(labels);

        let instrumentValue = this.getInstrumentValueWithTTL(key);
        let isNew = false;
        const newValue = updater(instrumentValue?.value);

        if (instrumentValue === undefined) {
            instrumentValue = {
                labels: Object.freeze({ ...labels }),
                value: newValue,
            };
            isNew = true;
        } else {
            instrumentValue.value = newValue;
        }

        if (this.options.ttl) {
            instrumentValue.expireAt = Date.now() + this.options.ttl;
        }

        this.values.set(key, instrumentValue);

        if (isNew) {
            this.internalMetrics?.onTimeseriesAdded(this.name, this.componentsCount);
        }
    }

    public getValue(labels: Labels): TValue | undefined {
        const key = generateKey(labels);
        return this.getInstrumentValueWithTTL(key)?.value;
    }

    public remove(labels: Labels): void {
        const key = generateKey(labels);
        this.removeValue(key);
    }

    public removeAll(): void {
        const instrumentCount = this.getInstrumentValueCount();
        this.values.clear();
        this.internalMetrics?.onTimeseriesRemoved(this.name, instrumentCount, this.componentsCount);
    }

    private removeValue(key: string): void {
        if (this.values.delete(key)) {
            this.internalMetrics?.onTimeseriesRemoved(this.name, 1, this.componentsCount);
        }
    }

    private getInstrumentValueWithTTL(key: string): InstrumentValue<TValue> | undefined {
        if (this.options.ttl) {
            const instrumentValue = this.values.get(key);
            if (instrumentValue?.expireAt && instrumentValue.expireAt < Date.now()) {
                this.removeValue(key);
                return undefined;
            }
        }

        return this.values.get(key);
    }

    public *getInstrumentValues(): Generator<InstrumentValue<TValue>> {
        for (const value of this.values.values()) {
            yield value;
        }
    }

    public clearExpiredValues(): void {
        if (!this.options.ttl) {
            return;
        }

        const now = Date.now();
        for (const [key, instrumentValue] of this.values) {
            if (instrumentValue.expireAt && instrumentValue.expireAt < now) {
                this.removeValue(key);
            }
        }
    }

    private validateLabels(labels: Labels): void {
        if ("__name__" in labels) {
            throw new Error("Label __name__ is reserved");
        }
    }

    public getInstrumentValueCount(): number {
        return this.values.size;
    }
}
