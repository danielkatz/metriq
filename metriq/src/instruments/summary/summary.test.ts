import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { MetricsImpl } from "../../metrics";
import { DEFAULT_AGE_BUCKETS, DEFAULT_COMPRESSION, DEFAULT_PERCENTILES } from "./summary";

describe("Summary", () => {
    let metrics: MetricsImpl;

    beforeEach(() => {
        metrics = new MetricsImpl();
    });

    describe("options and validation", () => {
        it("should create a summary with default options", () => {
            const summary = metrics.createSummary("summary", "description");

            expect(summary.percentiles).toEqual(DEFAULT_PERCENTILES);
            expect(summary.maxAgeSeconds).toBeUndefined();
            expect(summary.ageBuckets).toBeUndefined();
            expect(summary.compression).toBe(DEFAULT_COMPRESSION);
        });

        it("should sort custom percentiles in ascending order", () => {
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [0.99, 0.5, 0.9, 0, 1],
            });

            expect(summary.percentiles).toEqual([0, 0.5, 0.9, 0.99, 1]);
        });

        it("should allow empty percentiles array for sum/count-only summary", () => {
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [],
            });

            summary.observe(1.5);
            summary.observe(2.5);

            const value = summary.getDebugValue({})!;
            expect(value.percentiles.size).toBe(0);
            expect(value.sum).toBe(4);
            expect(value.count).toBe(2);
            expect(summary.getValue({})?.digest).toBeUndefined();
        });

        it("should reject invalid percentiles", () => {
            expect(() => metrics.createSummary("s1", "d", { percentiles: "invalid" as unknown as number[] })).toThrow(
                "Percentiles must be an array",
            );

            expect(() => metrics.createSummary("s2", "d", { percentiles: [-0.1] })).toThrow(
                "Percentiles must be numbers between 0 and 1",
            );

            expect(() => metrics.createSummary("s3", "d", { percentiles: [1.1] })).toThrow(
                "Percentiles must be numbers between 0 and 1",
            );

            expect(() => metrics.createSummary("s4", "d", { percentiles: [NaN] })).toThrow(
                "Percentiles must be numbers between 0 and 1",
            );

            expect(() => metrics.createSummary("s5", "d", { percentiles: [0.5, 0.5] })).toThrow(
                "Percentiles must be unique",
            );
        });

        it("should configure sliding window with default ageBuckets when maxAgeSeconds is set", () => {
            const summary = metrics.createSummary("summary", "description", {
                maxAgeSeconds: 600,
            });

            expect(summary.maxAgeSeconds).toBe(600);
            expect(summary.ageBuckets).toBe(DEFAULT_AGE_BUCKETS);
        });

        it("should treat maxAgeSeconds: Infinity as cumulative", () => {
            const summary = metrics.createSummary("summary", "description", {
                maxAgeSeconds: Infinity,
            });

            expect(summary.maxAgeSeconds).toBeUndefined();
            expect(summary.ageBuckets).toBeUndefined();
        });

        it("should reject invalid maxAgeSeconds, ageBuckets, and compression", () => {
            expect(() => metrics.createSummary("s1", "d", { maxAgeSeconds: 0 })).toThrow(
                "maxAgeSeconds must be a positive number",
            );
            expect(() => metrics.createSummary("s2", "d", { maxAgeSeconds: -10 })).toThrow(
                "maxAgeSeconds must be a positive number",
            );
            expect(() => metrics.createSummary("s3", "d", { maxAgeSeconds: NaN })).toThrow(
                "maxAgeSeconds must be a positive number",
            );

            expect(() => metrics.createSummary("s4", "d", { ageBuckets: 5 })).toThrow(
                "ageBuckets requires a finite maxAgeSeconds",
            );
            expect(() => metrics.createSummary("s5", "d", { maxAgeSeconds: Infinity, ageBuckets: 5 })).toThrow(
                "ageBuckets requires a finite maxAgeSeconds",
            );
            expect(() => metrics.createSummary("s6", "d", { maxAgeSeconds: 60, ageBuckets: 0 })).toThrow(
                "ageBuckets must be a positive integer",
            );
            expect(() => metrics.createSummary("s7", "d", { maxAgeSeconds: 60, ageBuckets: 2.5 })).toThrow(
                "ageBuckets must be a positive integer",
            );

            expect(() => metrics.createSummary("s8", "d", { compression: 0 })).toThrow(
                "Compression must be a positive finite number",
            );
            expect(() => metrics.createSummary("s9", "d", { compression: Infinity })).toThrow(
                "Compression must be a positive finite number",
            );
        });

        it("should reject reserved quantile label", () => {
            const summary = metrics.createSummary("summary", "description");

            expect(() => summary.observe({ quantile: "0.5" }, 1)).toThrow("Label quantile is reserved");
            expect(() =>
                metrics.createSummary("summary2", "description", {
                    commonLabels: { quantile: "0.5" },
                }),
            ).toThrow("Label quantile is reserved");
        });
    });

    describe("observations and labels", () => {
        it("should return undefined when no observations are made", () => {
            const summary = metrics.createSummary("summary", "description");

            expect(summary.getDebugValue({})).toBeUndefined();
        });

        it("should calculate percentiles, sum, and count accurately", () => {
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [0.5, 0.9, 0.99],
            });

            for (let i = 1; i <= 100; i++) {
                summary.observe(i);
            }

            const value = summary.getDebugValue({})!;
            expect(value.percentiles.get(0.5)).toBeCloseTo(50.5, 0);
            expect(value.percentiles.get(0.9)).toBeCloseTo(90.5, 0);
            expect(value.percentiles.get(0.99)).toBeCloseTo(99.5, 0);
            expect(value.sum).toBe(5050);
            expect(value.count).toBe(100);
        });

        it("should handle multiple label sets independently", () => {
            type RouteLabels = { method: string };
            const summary = metrics.createSummary<RouteLabels>("summary", "description", {
                percentiles: [0.5],
            });

            summary.observe({ method: "GET" }, 1.5);
            summary.observe({ method: "POST" }, 2.5);
            summary.observe({ method: "POST" }, 3.5);

            const getVal = summary.getDebugValue({ method: "GET" })!;
            expect(getVal.sum).toBe(1.5);
            expect(getVal.count).toBe(1);
            expect(getVal.percentiles.get(0.5)).toBe(1.5);

            const postVal = summary.getDebugValue({ method: "POST" })!;
            expect(postVal.sum).toBe(6);
            expect(postVal.count).toBe(2);
            expect(postVal.percentiles.get(0.5)).toBe(3);

            expect(summary.getDebugValue({ method: "DELETE" })).toBeUndefined();
        });
    });

    describe("sliding window", () => {
        beforeEach(() => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it("should age out old observations while keeping sum and count cumulative", () => {
            // 10s window split into 5 buckets => 2s per rotation step
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [0.5],
                maxAgeSeconds: 10,
                ageBuckets: 5,
            });

            // t = 0s: observe low values (10)
            for (let i = 0; i < 20; i++) {
                summary.observe(10);
            }
            expect(summary.getDebugValue({})!.percentiles.get(0.5)).toBe(10);

            // t = 6s: observe high values (100)
            vi.advanceTimersByTime(6000);
            for (let i = 0; i < 20; i++) {
                summary.observe(100);
            }
            // Still contains both 10s and 100s at t=6s
            const midVal = summary.getDebugValue({})!;
            expect(midVal.sum).toBe(2200);
            expect(midVal.count).toBe(40);
            expect(midVal.percentiles.get(0.5)!).toBeGreaterThan(10);
            expect(midVal.percentiles.get(0.5)!).toBeLessThan(100);

            // t = 10s: oldest buckets from t=0 have rotated out; head bucket only has t >= 2s (all 100s!)
            vi.advanceTimersByTime(4000);
            const agedVal = summary.getDebugValue({})!;
            expect(agedVal.percentiles.get(0.5)).toBe(100);
            // sum and count remain cumulative
            expect(agedVal.sum).toBe(2200);
            expect(agedVal.count).toBe(40);
        });

        it("should return NaN quantiles when entire sliding window expires without new data", () => {
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [0.5, 0.99],
                maxAgeSeconds: 10,
                ageBuckets: 5,
            });

            summary.observe(42);
            expect(summary.getDebugValue({})!.percentiles.get(0.5)).toBe(42);

            vi.advanceTimersByTime(10_000);

            const expired = summary.getDebugValue({})!;
            expect(expired.percentiles.get(0.5)).toBeNaN();
            expect(expired.percentiles.get(0.99)).toBeNaN();
            expect(expired.sum).toBe(42);
            expect(expired.count).toBe(1);
        });

        it("should recover cleanly after long idle periods far exceeding maxAgeSeconds", () => {
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [0.5],
                maxAgeSeconds: 10,
                ageBuckets: 5,
            });

            summary.observe(1);

            // Advance 1 hour (360x maxAgeSeconds)
            vi.advanceTimersByTime(3_600_000);

            summary.observe(50);
            // Advance 1ms — must NOT wipe out the observation due to stale rotation timestamp
            vi.advanceTimersByTime(1);
            summary.observe(60);

            const val = summary.getDebugValue({})!;
            expect(val.percentiles.get(0.5)).toBe(55);
            expect(val.sum).toBe(111);
            expect(val.count).toBe(3);
        });

        it("should support single-bucket tumbling window (ageBuckets: 1)", () => {
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [0.5],
                maxAgeSeconds: 5,
                ageBuckets: 1,
            });

            summary.observe(10);
            vi.advanceTimersByTime(4999);
            expect(summary.getDebugValue({})!.percentiles.get(0.5)).toBe(10);

            vi.advanceTimersByTime(1);
            expect(summary.getDebugValue({})!.percentiles.get(0.5)).toBeNaN();

            summary.observe(25);
            expect(summary.getDebugValue({})!.percentiles.get(0.5)).toBe(25);
        });

        it("should handle backwards clock jump safely", () => {
            const summary = metrics.createSummary("summary", "description", {
                percentiles: [0.5],
                maxAgeSeconds: 10,
                ageBuckets: 5,
            });

            summary.observe(10);
            vi.setSystemTime(new Date("2025-12-31T23:59:00.000Z"));
            summary.observe(20);

            expect(summary.getDebugValue({})!.percentiles.get(0.5)).toBe(15);
        });
    });
});
