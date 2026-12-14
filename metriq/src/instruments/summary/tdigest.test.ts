import { describe, it, expect } from "vitest";
import { TDigest } from "./tdigest";

// Deterministic PRNG (Mulberry32) for reproducible statistical tests
function createRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function exactQuantile(sorted: Float64Array, q: number): number {
    const n = sorted.length;
    if (n === 0) return NaN;
    if (q <= 0) return sorted[0];
    if (q >= 1) return sorted[n - 1];
    const index = q * n;
    if (index <= 0.5) return sorted[0];
    if (index >= n - 0.5) return sorted[n - 1];
    const lo = Math.floor(index - 0.5);
    const frac = index - 0.5 - lo;
    return sorted[lo] + frac * (sorted[lo + 1] - sorted[lo]);
}

function exactRankError(sorted: Float64Array, estimatedValue: number, targetQ: number): number {
    // Binary search for rank of estimatedValue in sorted array
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (sorted[mid] < estimatedValue) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    const lowerRank = lo / sorted.length;

    lo = 0;
    hi = sorted.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (sorted[mid] <= estimatedValue) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    const upperRank = lo / sorted.length;

    if (targetQ >= lowerRank && targetQ <= upperRank) {
        return 0;
    }
    return Math.min(Math.abs(targetQ - lowerRank), Math.abs(targetQ - upperRank));
}

describe("TDigest", () => {
    describe("validation", () => {
        it("should reject invalid compression values", () => {
            expect(() => new TDigest(0)).toThrow("Compression must be a positive finite number");
            expect(() => new TDigest(-10)).toThrow("Compression must be a positive finite number");
            expect(() => new TDigest(NaN)).toThrow("Compression must be a positive finite number");
            expect(() => new TDigest(Infinity)).toThrow("Compression must be a positive finite number");
        });
    });

    describe("edge cases", () => {
        it("should return NaN when empty", () => {
            const digest = new TDigest();

            expect(digest.count).toBe(0);
            expect(digest.quantile(0.5)).toBeNaN();
            expect(digest.quantiles([0, 0.5, 1])).toEqual([NaN, NaN, NaN]);
            expect(digest.quantiles([])).toEqual([]);
        });

        it("should handle a single observation", () => {
            const digest = new TDigest();
            digest.add(42);

            expect(digest.count).toBe(1);
            expect(digest.quantile(0)).toBe(42);
            expect(digest.quantile(0.5)).toBe(42);
            expect(digest.quantile(1)).toBe(42);
            expect(digest.quantiles([0, 0.5, 1])).toEqual([42, 42, 42]);
        });

        it("should be exact for small datasets", () => {
            const digest = new TDigest(100);
            for (const v of [50, 10, 40, 20, 30]) {
                digest.add(v);
            }

            expect(digest.quantile(0)).toBe(10);
            expect(digest.quantile(0.5)).toBe(30);
            expect(digest.quantile(1)).toBe(50);
            expect(digest.centroidCount).toBe(5);
        });

        it("should compute exact median for even small dataset", () => {
            const digest = new TDigest(100);
            digest.add(10);
            digest.add(20);

            expect(digest.quantile(0)).toBe(10);
            expect(digest.quantile(0.5)).toBe(15);
            expect(digest.quantile(1)).toBe(20);
        });

        it("should handle all identical values", () => {
            const digest = new TDigest(100);
            for (let i = 0; i < 5000; i++) {
                digest.add(7.5);
            }

            for (const q of [0, 0.01, 0.5, 0.99, 1]) {
                expect(digest.quantile(q)).toBe(7.5);
            }
        });

        it("should handle negative values", () => {
            const digest = new TDigest(100);
            for (let i = -1000; i <= 1000; i++) {
                digest.add(i);
            }

            expect(digest.quantile(0)).toBe(-1000);
            expect(digest.quantile(0.5)).toBeCloseTo(0, 0);
            expect(digest.quantile(1)).toBe(1000);
        });

        it("should ignore NaN observations without corrupting state", () => {
            const digest = new TDigest(100);
            digest.add(10);
            digest.add(NaN);
            digest.add(20);
            digest.add(NaN);
            digest.add(30);

            expect(digest.count).toBe(3);
            expect(digest.quantile(0.5)).toBe(20);
        });

        it("should handle Infinity and -Infinity without producing NaN", () => {
            const digest = new TDigest(100);
            digest.add(-Infinity);
            for (let i = 0; i < 1000; i++) {
                digest.add(i);
            }
            digest.add(Infinity);

            expect(digest.quantile(0)).toBe(-Infinity);
            expect(digest.quantile(1)).toBe(Infinity);
            expect(digest.quantile(0.5)).toBeGreaterThan(450);
            expect(digest.quantile(0.5)).toBeLessThan(550);
            expect(Number.isNaN(digest.quantile(0.01))).toBe(false);
            expect(Number.isNaN(digest.quantile(0.99))).toBe(false);
        });

        it("should clamp quantiles outside [0, 1]", () => {
            const digest = new TDigest(100);
            digest.add(5);
            digest.add(10);
            digest.add(15);

            expect(digest.quantile(-0.5)).toBe(5);
            expect(digest.quantile(1.5)).toBe(15);
            expect(digest.quantiles([-1, 0.5, 2])).toEqual([5, 10, 15]);
        });

        it("should reset cleanly", () => {
            const digest = new TDigest(100);
            for (let i = 0; i < 2000; i++) {
                digest.add(i);
            }
            expect(digest.count).toBe(2000);

            digest.reset();
            expect(digest.count).toBe(0);
            expect(digest.centroidCount).toBe(0);
            expect(digest.quantile(0.5)).toBeNaN();

            digest.add(99);
            expect(digest.count).toBe(1);
            expect(digest.quantile(0.5)).toBe(99);
        });
    });

    describe("accuracy and bounds", () => {
        const testQuantiles = [0.001, 0.01, 0.05, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99, 0.999];

        it("should achieve tight rank error on uniform distribution (N=50,000)", () => {
            const rng = createRng(12345);
            const n = 50_000;
            const values = new Float64Array(n);
            const digest = new TDigest(100);

            for (let i = 0; i < n; i++) {
                const v = rng();
                values[i] = v;
                digest.add(v);
            }
            values.sort();

            for (const q of testQuantiles) {
                const est = digest.quantile(q);
                const rankErr = exactRankError(values, est, q);
                // Tighter bounds near the tails, < 0.005 everywhere
                const maxAllowed = q <= 0.01 || q >= 0.99 ? 0.001 : 0.005;
                expect(rankErr).toBeLessThan(maxAllowed);
            }

            // Exact min and max
            expect(digest.quantile(0)).toBe(values[0]);
            expect(digest.quantile(1)).toBe(values[n - 1]);
        });

        it("should achieve tight rank error on heavy-tailed exponential distribution (N=50,000)", () => {
            const rng = createRng(67890);
            const n = 50_000;
            const values = new Float64Array(n);
            const digest = new TDigest(100);

            for (let i = 0; i < n; i++) {
                const u = Math.max(1e-12, rng());
                const v = -Math.log(u);
                values[i] = v;
                digest.add(v);
            }
            values.sort();

            for (const q of testQuantiles) {
                const est = digest.quantile(q);
                const rankErr = exactRankError(values, est, q);
                const maxAllowed = q <= 0.01 || q >= 0.99 ? 0.001 : 0.005;
                expect(rankErr).toBeLessThan(maxAllowed);
            }
        });

        it("should handle discrete step distribution accurately (90% zeros, 10% ones)", () => {
            const rng = createRng(42);
            const digest = new TDigest(100);

            for (let i = 0; i < 20_000; i++) {
                digest.add(rng() < 0.9 ? 0 : 1);
            }

            expect(digest.quantile(0.5)).toBe(0);
            expect(digest.quantile(0.85)).toBe(0);
            expect(digest.quantile(0.95)).toBe(1);
            expect(digest.quantile(0.99)).toBe(1);
        });

        it("should resist bias on sorted ascending and descending inputs", () => {
            const n = 20_000;
            const asc = new TDigest(100);
            const desc = new TDigest(100);
            const sorted = new Float64Array(n);

            for (let i = 0; i < n; i++) {
                sorted[i] = i;
                asc.add(i);
                desc.add(n - 1 - i);
            }

            for (const q of [0.01, 0.1, 0.5, 0.9, 0.99]) {
                const expected = exactQuantile(sorted, q);
                expect(Math.abs(asc.quantile(q) - expected) / n).toBeLessThan(0.005);
                expect(Math.abs(desc.quantile(q) - expected) / n).toBeLessThan(0.005);
            }
        });

        it("should keep centroid count strictly bounded regardless of N", () => {
            const digest = new TDigest(100);
            const rng = createRng(999);

            for (let i = 0; i < 50_000; i++) {
                digest.add(rng() * 1000);
            }
            digest.compress();

            // k_1 with span = compression produces ~compression centroids (strictly <= 2 * compression)
            expect(digest.centroidCount).toBeLessThanOrEqual(200);
            expect(digest.centroidCount).toBeGreaterThan(20);
        });

        it("should produce monotonic quantiles and consistent batch vs single lookup", () => {
            const rng = createRng(54321);
            const digest = new TDigest(100);

            for (let i = 0; i < 10_000; i++) {
                digest.add(rng() * 100);
            }

            const qs = [0, 0.001, 0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99, 0.999, 1];
            const batch = digest.quantiles(qs);

            for (let i = 0; i < qs.length; i++) {
                expect(batch[i]).toBe(digest.quantile(qs[i]));
                if (i > 0) {
                    expect(batch[i]).toBeGreaterThanOrEqual(batch[i - 1]);
                }
            }
        });
    });
});
