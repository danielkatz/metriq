import { TDigest } from "./tdigest";

export interface QuantileDigest {
    observe(value: number): void;
    quantile(q: number): number;
    quantiles(sortedQs: readonly number[]): number[];
    reset(): void;
}

export class CumulativeDigest implements QuantileDigest {
    private readonly tdigest: TDigest;

    constructor(compression: number) {
        this.tdigest = new TDigest(compression);
    }

    public observe(value: number): void {
        this.tdigest.add(value);
    }

    public quantile(q: number): number {
        return this.tdigest.quantile(q);
    }

    public quantiles(sortedQs: readonly number[]): number[] {
        return this.tdigest.quantiles(sortedQs);
    }

    public reset(): void {
        this.tdigest.reset();
    }
}

/**
 * Sliding-window quantile estimator backed by a ring buffer of TDigest buckets.
 *
 * Follows Prometheus client_golang / prom-client semantics:
 * - The window of `maxAgeSeconds` is divided into `ageBuckets` equal time slices.
 * - Each observation is recorded into all active buckets.
 * - As each slice elapses, the oldest bucket is reset and the head advances,
 *   so reading from `buckets[head]` always reflects the most recent
 *   `((ageBuckets - 1) / ageBuckets) * maxAgeSeconds` to `maxAgeSeconds` of observations
 *   in O(1) without merging buckets on scrape.
 */
export class SlidingWindowDigest implements QuantileDigest {
    private readonly buckets: TDigest[];
    private readonly ageBuckets: number;
    private readonly stepIntervalMs: number;
    private head: number = 0;
    private lastRotationMs: number;

    constructor(maxAgeSeconds: number, ageBuckets: number, compression: number) {
        this.ageBuckets = ageBuckets;
        this.stepIntervalMs = (maxAgeSeconds * 1000) / ageBuckets;
        this.buckets = new Array<TDigest>(ageBuckets);
        for (let i = 0; i < ageBuckets; i++) {
            this.buckets[i] = new TDigest(compression);
        }
        this.lastRotationMs = Date.now();
    }

    public observe(value: number): void {
        this.rotateIfExpired();
        for (let i = 0; i < this.ageBuckets; i++) {
            this.buckets[i].add(value);
        }
    }

    public quantile(q: number): number {
        this.rotateIfExpired();
        return this.buckets[this.head].quantile(q);
    }

    public quantiles(sortedQs: readonly number[]): number[] {
        this.rotateIfExpired();
        return this.buckets[this.head].quantiles(sortedQs);
    }

    public reset(): void {
        for (let i = 0; i < this.ageBuckets; i++) {
            this.buckets[i].reset();
        }
        this.head = 0;
        this.lastRotationMs = Date.now();
    }

    private rotateIfExpired(): void {
        const now = Date.now();
        const elapsed = now - this.lastRotationMs;
        const stepsToRotate = Math.floor(elapsed / this.stepIntervalMs);

        if (stepsToRotate <= 0) {
            return;
        }

        if (stepsToRotate >= this.ageBuckets) {
            for (let i = 0; i < this.ageBuckets; i++) {
                this.buckets[i].reset();
            }
            this.head = 0;
            this.lastRotationMs = now;
        } else {
            for (let i = 0; i < stepsToRotate; i++) {
                this.buckets[this.head].reset();
                this.head = (this.head + 1) % this.ageBuckets;
            }
            this.lastRotationMs += stepsToRotate * this.stepIntervalMs;
        }
    }
}
