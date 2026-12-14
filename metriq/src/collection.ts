import type { Labels } from "./types";

export interface MetricPoint<T> {
    readonly labels: Readonly<Labels>;
    readonly value: T;
}

export interface MetricFamily<K extends string, V> {
    readonly kind: K;
    readonly name: string;
    readonly description: string;
    points(): Iterable<MetricPoint<V>>;
}

export interface HistogramValue {
    readonly count: number;
    readonly sum: number;
    /** Cumulative counts, one for each finite upper bound. The +Inf count is count. */
    readonly counts: readonly number[];
}

export interface SummaryValue {
    readonly count: number;
    readonly sum: number;
    /** One value per quantile in the family's percentiles array. */
    readonly quantiles: readonly number[];
}

export type CollectedMetric =
    | MetricFamily<"counter", number>
    | MetricFamily<"gauge", number>
    | (MetricFamily<"histogram", HistogramValue> & { readonly buckets: readonly number[] })
    | (MetricFamily<"summary", SummaryValue> & { readonly percentiles: readonly number[] });

export interface MetricSource {
    collect(): AsyncIterable<CollectedMetric>;
    /** Runs after formatting. The stream waits for this hook and propagates failures. */
    onScrape?(bytes: number, durationSeconds: number): void | Promise<void>;
}
