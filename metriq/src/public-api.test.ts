import { describe, expect, it, vi } from "vitest";
import { text } from "node:stream/consumers";
import { metriq, prometheus, type InstrumentFactory, type MetricSource, type CollectedMetric } from "./index";
import { scrapeHandler as nodeHandler } from "./node";

function jobs(factory: InstrumentFactory) {
    const completed = factory.createCounter<{ result: "ok" | "error" }>("jobs", "Completed jobs");
    const duration = factory.createHistogram("seconds", "Job duration", { buckets: [1] });
    return {
        completed,
        duration,
        finish(result: "ok" | "error", seconds: number) {
            completed.increment({ result });
            duration.observe(seconds);
        },
    };
}

describe("public instrumentation contract", () => {
    it("composes instruments on either factory and keeps separate instances isolated", async () => {
        const m = metriq({ enableInternalMetrics: false });
        const first = jobs(m);
        const second = jobs(m.createRegistry({ commonPrefix: "worker_" }));
        first.finish("ok", 2.5);
        expect(first.completed.getDebugValue({ result: "ok" })).toBe(1);
        expect(first.duration.getDebugValue()).toEqual({ count: 1, sum: 2.5, buckets: new Map([[1, 0]]) });
        expect(second.duration.getDebugValue()).toBeUndefined();
        expect(jobs(metriq()).duration.getDebugValue()).toBeUndefined();
        const families: CollectedMetric[] = [];
        for await (const family of m.collect()) families.push(family);
        expect(families.map((f) => f.name)).toEqual(["jobs", "seconds", "worker_jobs", "worker_seconds"]);
        expect([...families[1].points()]).toEqual([{ labels: {}, value: { count: 1, sum: 2.5, counts: [0] } }]);
        expect(await prometheus(m)().text()).toContain('seconds_bucket{le="+Inf"} 1\nseconds_sum 2.5\nseconds_count 1');
    });

    it("accepts a structural source in Web and Node adapters", async () => {
        const source: MetricSource = {
            async *collect(): AsyncGenerator<CollectedMetric> {
                yield await Promise.resolve<CollectedMetric>({
                    kind: "counter",
                    name: "requests",
                    description: "Requests",
                    points: () => [{ labels: {}, value: 7 }],
                });
            },
        };
        expect(await prometheus(source)().text()).toContain("requests 7\n");
        expect(await text(nodeHandler(source).scrape("application/openmetrics-text").stream)).toContain(
            "requests_total 7\n# EOF\n",
        );
    });

    it.each(["throw", "reject"])("propagates onScrape failures through both streams (%s)", async (mode) => {
        const m = metriq({ enableInternalMetrics: false });
        m.createCounter("requests", "Requests").increment();
        const error = new Error("scrape hook failed");
        const onScrape = vi.fn(() => {
            if (mode === "throw") throw error;
            return Promise.reject(error);
        });
        const source: MetricSource = { collect: () => m.collect(), onScrape };
        await expect(text(nodeHandler(source).scrape().stream)).rejects.toBe(error);
        await expect(prometheus(source)().text()).rejects.toBe(error);
        expect(onScrape).toHaveBeenCalledTimes(2);
    });

    it("propagates collection errors through the Node stream", async () => {
        const m = metriq();
        m.addCollectCallback(() => {
            throw new Error("collection failed");
        });
        await expect(text(nodeHandler(m).scrape().stream)).rejects.toThrow("collection failed");
    });

    it("awaits callbacks and allows extensions to unsubscribe", async () => {
        const m = metriq({ enableInternalMetrics: false });
        const gauge = m.createGauge("queue", "Queue");
        const unsubscribe = m.addCollectCallback(async () => gauge.set(await Promise.resolve(5)));
        expect(await prometheus(m)().text()).toContain("queue 5");
        unsubscribe();
        gauge.remove();
        expect(await prometheus(m)().text()).not.toContain("queue 5");
    });

    it("expires series on collection without requiring a debug read", async () => {
        vi.useFakeTimers();
        try {
            const m = metriq({ enableInternalMetrics: false, defaultTtl: 50 });
            const c = m.createCounter("jobs", "Jobs");
            c.increment({ id: "old" });
            vi.advanceTimersByTime(25);
            c.increment({ id: "new" });
            vi.advanceTimersByTime(25);
            const output = await prometheus(m)().text();
            expect(output).not.toContain("old");
            expect(output).toContain('jobs{id="new"} 1');
            c.increment({ id: "old" });
            expect(c.getDebugValue({ id: "old" })).toBe(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it("keys updates, reads and removal by effective labels, without freezing caller objects", async () => {
        const m = metriq({ commonLabels: { app: "api" }, enableInternalMetrics: false });
        const c = m.createCounter("jobs", "Jobs");
        const labels = { app: "api" };
        c.increment();
        c.increment(labels, 2);
        labels.app = "worker";
        c.increment(labels);
        expect(c.getDebugValue()).toBe(3);
        expect(c.getDebugValue(labels)).toBe(1);
        expect(await prometheus(m)().text()).toContain('jobs{app="api"} 3\njobs{app="worker"} 1');
        c.remove({ app: "api" });
        expect(c.getDebugValue()).toBeUndefined();
    });

    it("handles separators, reordered labels and undefined values consistently", () => {
        const c = metriq().createCounter("jobs", "Jobs");
        c.increment({ a: "b1:c1:d" });
        c.increment({ a: "b", c: "d" }, 2);
        c.increment({ a: undefined }, 3);
        c.increment({ a: "" });
        expect(c.getDebugValue({ a: "b1:c1:d" })).toBe(1);
        expect(c.getDebugValue({ c: "d", a: "b" })).toBe(2);
        expect(c.getDebugValue({ a: "" })).toBe(4);
    });

    it("reserves generated names across registries atomically", () => {
        const m = metriq();
        const scoped = m.createRegistry({ commonPrefix: "app_" });
        m.createGauge("app_time_count", "Count");
        expect(() => scoped.createHistogram("time", "Time")).toThrow("app_time_count");
        scoped.createGauge("time", "Time");
        scoped.createCounter("jobs", "Completed");
        expect(() => m.createGauge("app_jobs_total", "Total")).toThrow("app_jobs_total");
        scoped.createSummary("size", "Size");
        expect(() => m.createGauge("app_size_sum", "Sum")).toThrow("app_size_sum");
    });

    it("rejects reserved labels on common and dynamic labels", () => {
        const m = metriq();
        expect(() => m.createHistogram("time", "Time", { commonLabels: { le: "1" } })).toThrow("le is reserved");
        const h = m.createHistogram("time", "Time");
        expect(() => h.observe({ le: "1" }, 2)).toThrow("le is reserved");
    });

    it("requires a label even when its value can be undefined", () => {
        type RequiredId = { id: string | undefined };
        const m = metriq();
        const counter = m.createCounter<RequiredId>("events", "Events");
        const labels = { id: undefined };
        counter.increment(labels);
        expect(counter.getDebugValue(labels)).toBe(1);
        counter.remove(labels);
        expect(counter.getDebugValue(labels)).toBeUndefined();

        function _typeChecks() {
            // @ts-expect-error the id property is required
            counter.increment();
            // @ts-expect-error inspection requires the same label
            counter.getDebugValue();
            // @ts-expect-error removal requires the same label
            counter.remove();
            const gauge = m.createGauge<RequiredId>("g", "G");
            // @ts-expect-error a delta cannot replace the required labels
            gauge.decrement(1);
            // @ts-expect-error setting a gauge requires labels
            gauge.set(1);
            // @ts-expect-error histogram observations require labels
            m.createHistogram<RequiredId>("h", "H").observe(1);
            // @ts-expect-error summary observations require labels
            m.createSummary<RequiredId>("s", "S").observe(1);
        }
    });

    it("preserves optional literal types while allowing extra labels", () => {
        type Optional = { result?: "ok" | "error" };
        const m = metriq();
        const c = m.createCounter<Optional>("events", "Events");
        c.increment();
        c.increment({ result: "ok", extra: "yes" });
        expect(c.getDebugValue()).toBe(1);
        c.remove();
        expect(c.getDebugValue()).toBeUndefined();
        function _typeChecks() {
            // @ts-expect-error optional labels still constrain their values
            c.increment({ result: "wrong" });
            // @ts-expect-error lookups enforce the same constraints
            c.getDebugValue({ result: "wrong" });
            // @ts-expect-error gauges preserve optional labels
            m.createGauge<Optional>("g", "G").set({ result: "wrong" }, 1);
            // @ts-expect-error histograms preserve optional labels
            m.createHistogram<Optional>("h", "H").observe({ result: "wrong" }, 1);
            // @ts-expect-error summaries preserve optional labels
            m.createSummary<Optional>("s", "S").observe({ result: "wrong" }, 1);
            const { completed } = jobs(m);
            // @ts-expect-error removal requires the result label
            completed.remove({});
            // @ts-expect-error a required label cannot be omitted
            completed.getDebugValue();
        }
    });
});
