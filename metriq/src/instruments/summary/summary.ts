import { Instrument, InstrumentImpl, InstrumentOptions } from "../instrument";
import { RegistryImpl } from "../../registry";
import { HasRequiredKeys, Labels, RequiredLabels } from "../../types";
import { getLabelsAndRequiredValue } from "../../utils";
import { CumulativeDigest, QuantileDigest, SlidingWindowDigest } from "./digest";
import { DEFAULT_COMPRESSION } from "./tdigest";

export const DEFAULT_PERCENTILES: readonly number[] = Object.freeze([0.01, 0.05, 0.5, 0.9, 0.95, 0.99, 0.999]);
export const DEFAULT_AGE_BUCKETS = 5;
export { DEFAULT_COMPRESSION };

export type SummaryOptions = InstrumentOptions & {
    /**
     * Quantiles to calculate, each between 0 and 1 inclusive.
     * Defaults to `[0.01, 0.05, 0.5, 0.9, 0.95, 0.99, 0.999]`.
     * Pass an empty array `[]` to only track `_sum` and `_count`.
     */
    percentiles: Readonly<number[]>;

    /**
     * Duration in seconds of the sliding time window for quantile calculations.
     * Observations older than `maxAgeSeconds` age out of quantiles while `_sum` and `_count`
     * remain cumulative. When omitted (or `Infinity`), quantiles cover all observations.
     */
    maxAgeSeconds?: number;

    /**
     * Number of buckets in the sliding window ring buffer when `maxAgeSeconds` is finite.
     * Defaults to `5`.
     */
    ageBuckets?: number;

    /**
     * t-digest compression parameter controlling the accuracy vs. memory tradeoff.
     * Higher values retain more centroids for tighter accuracy; lower values use less memory.
     * Defaults to `100`.
     */
    compression?: number;
};

export type SummaryDebugValue = {
    percentiles: Readonly<Map<number, number>>;
    sum: number;
    count: number;
};

export type SummaryValue = {
    digest: QuantileDigest | undefined;
    sum: number;
    count: number;
};

interface BaseSummary<T extends Labels> extends Instrument {
    getDebugValue(labels: RequiredLabels<T>): Readonly<SummaryDebugValue> | undefined;
}

interface SummaryWithRequiredLabels<T extends Labels> extends BaseSummary<T> {
    observe(labels: RequiredLabels<T>, value: number): void;
}

interface SummaryWithOptionalLabels extends SummaryWithRequiredLabels<Labels> {
    observe(value: number): void;
    observe(labels: Labels, value: number): void;
}

export type Summary<T extends Labels = Labels> =
    HasRequiredKeys<T> extends true ? SummaryWithRequiredLabels<T> : SummaryWithOptionalLabels;

export class SummaryImpl<T extends Labels = Labels>
    extends InstrumentImpl<SummaryValue>
    implements SummaryWithOptionalLabels
{
    public readonly percentiles: Readonly<number[]>;
    public readonly maxAgeSeconds: number | undefined;
    public readonly ageBuckets: number | undefined;
    public readonly compression: number;

    constructor(name: string, description: string, registry: RegistryImpl, options?: Partial<SummaryOptions>) {
        super(name, description, registry, options);

        if (this.options.commonLabels && "quantile" in this.options.commonLabels) {
            throw new Error("Label quantile is reserved");
        }

        this.percentiles = parsePercentiles(options?.percentiles);
        this.maxAgeSeconds = parseMaxAgeSeconds(options?.maxAgeSeconds);
        this.ageBuckets = parseAgeBuckets(options?.ageBuckets, this.maxAgeSeconds);
        this.compression = parseCompression(options?.compression);

        this.componentsCount = this.percentiles.length + 2;
    }

    public observe(value: number): void;
    public observe(labels: RequiredLabels<T>, value: number): void;
    public observe(labelsOrValue?: number | RequiredLabels<T>, maybeValue?: number): void {
        const [labels = {}, value] = getLabelsAndRequiredValue(labelsOrValue, maybeValue);

        this.updateValue(labels, (values) => {
            if (typeof values === "undefined") {
                values = {
                    digest: this.createDigest(),
                    sum: 0,
                    count: 0,
                };
            }

            values.digest?.observe(value);
            values.sum += value;
            values.count++;

            return values;
        });
    }

    public getDebugValue(labels: RequiredLabels<T>): Readonly<SummaryDebugValue> | undefined {
        const values = super.getValue(labels);
        if (typeof values === "undefined") {
            return undefined;
        }

        const percentiles = new Map<number, number>();
        if (this.percentiles.length > 0 && values.digest) {
            const computed = values.digest.quantiles(this.percentiles);
            for (let i = 0; i < this.percentiles.length; i++) {
                percentiles.set(this.percentiles[i], computed[i]);
            }
        }

        return {
            percentiles,
            sum: values.sum,
            count: values.count,
        };
    }

    protected override validateLabels(labels: Labels): void {
        super.validateLabels(labels);
        if ("quantile" in labels) {
            throw new Error("Label quantile is reserved");
        }
    }

    private createDigest(): QuantileDigest | undefined {
        if (this.percentiles.length === 0) {
            return undefined;
        }

        if (this.maxAgeSeconds !== undefined && this.ageBuckets !== undefined) {
            return new SlidingWindowDigest(this.maxAgeSeconds, this.ageBuckets, this.compression);
        }

        return new CumulativeDigest(this.compression);
    }
}

function parsePercentiles(percentiles?: Readonly<number[]>): Readonly<number[]> {
    if (percentiles === undefined) {
        return DEFAULT_PERCENTILES;
    }

    if (!Array.isArray(percentiles)) {
        throw new Error("Percentiles must be an array");
    }

    const input: readonly number[] = percentiles;

    if (input.some((p) => typeof p !== "number" || !Number.isFinite(p) || p < 0 || p > 1)) {
        throw new Error("Percentiles must be numbers between 0 and 1");
    }

    const sorted: number[] = [...input].sort((a, b) => a - b);

    for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] === sorted[i - 1]) {
            throw new Error("Percentiles must be unique");
        }
    }

    return Object.freeze(sorted);
}

function parseMaxAgeSeconds(maxAgeSeconds?: number): number | undefined {
    if (maxAgeSeconds === undefined || maxAgeSeconds === Infinity) {
        return undefined;
    }

    if (typeof maxAgeSeconds !== "number" || Number.isNaN(maxAgeSeconds) || maxAgeSeconds <= 0) {
        throw new Error("maxAgeSeconds must be a positive number");
    }

    return maxAgeSeconds;
}

function parseAgeBuckets(ageBuckets: number | undefined, maxAgeSeconds: number | undefined): number | undefined {
    if (maxAgeSeconds === undefined) {
        if (ageBuckets !== undefined) {
            throw new Error("ageBuckets requires a finite maxAgeSeconds");
        }
        return undefined;
    }

    if (ageBuckets === undefined) {
        return DEFAULT_AGE_BUCKETS;
    }

    if (typeof ageBuckets !== "number" || !Number.isInteger(ageBuckets) || ageBuckets <= 0) {
        throw new Error("ageBuckets must be a positive integer");
    }

    return ageBuckets;
}

function parseCompression(compression?: number): number {
    if (compression === undefined) {
        return DEFAULT_COMPRESSION;
    }

    if (typeof compression !== "number" || !Number.isFinite(compression) || compression <= 0) {
        throw new Error("Compression must be a positive finite number");
    }

    return compression;
}
