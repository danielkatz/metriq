import { it, expect, describe, beforeEach } from "vitest";
import { Buffer } from "node:buffer";
import { PassThrough, Readable } from "node:stream";
import { metriq } from "../index";
import { prometheusExporter } from "../node";
import { PrometheusExporter } from "./prometheus-exporter";
import { MetricsImpl } from "../metrics";
import { InternalMetricsImpl } from "../internal-metrics";

function consumeNodeStream(stream: Readable): Promise<string> {
    return new Promise((resolve, reject) => {
        let data = "";
        stream.on("data", (chunk) => {
            data += chunk;
        });
        stream.on("end", () => resolve(data));
        stream.on("error", reject);
    });
}

describe("Prometheus exporter", () => {
    let metrics: MetricsImpl;
    let internalMetrics: InternalMetricsImpl;
    let exporter: PrometheusExporter;

    describe("with default options", () => {
        beforeEach(() => {
            metrics = metriq() as MetricsImpl;
            internalMetrics = metrics.internalMetrics as InternalMetricsImpl;
            exporter = prometheusExporter(metrics);
        });

        it("should return metrics in prometheus format with correct content type and status", async () => {
            const stream = exporter.generateStream();
            const content = await consumeNodeStream(stream);

            expect(content.length).toBeGreaterThan(0);
            expect(content).toContain(internalMetrics.scrapeDurationGauge.name);
            expect(content).toContain(internalMetrics.scrapeBytesGauge.name);
            expect(content).toContain(internalMetrics.scrapeCount.name);
            expect(exporter.contentType).toBe("text/plain; version=0.0.4; charset=utf-8");
        });

        it("should update the metrics on scrape", async () => {
            const stream = exporter.generateStream();
            const content = await consumeNodeStream(stream);

            expect(content.length).toBeGreaterThan(0);
            expect(internalMetrics.scrapeCount.getDebugValue({})).toBe(1);
            expect(internalMetrics.scrapeBytesGauge.getDebugValue({})).toBeGreaterThan(0);
            expect(internalMetrics.scrapeDurationGauge.getDebugValue({})).not.toBeUndefined();
        });

        it("should count scrapes", async () => {
            await consumeNodeStream(exporter.generateStream());
            await consumeNodeStream(exporter.generateStream());
            await consumeNodeStream(exporter.generateStream());

            expect(internalMetrics.scrapeCount.getDebugValue({})).toBe(3);
        });

        it("should count bytes scraped", async () => {
            const stream = exporter.generateStream();
            const content = await consumeNodeStream(stream);

            const totalBytes = Buffer.byteLength(content);
            expect(totalBytes).toBeGreaterThan(0);
            expect(internalMetrics.scrapeBytesGauge.getDebugValue({})).toBe(totalBytes);
        });

        it("should expose custom metrics", async () => {
            const customMetric = metrics.createCounter("custom_metric", "A custom metric");
            const stream = exporter.generateStream();
            const content = await consumeNodeStream(stream);

            expect(content).toContain(customMetric.name);
        });

        it("writeToStream should write to stream", async () => {
            const stream = new PassThrough();
            await exporter.writeToStream(stream);
            const content = await consumeNodeStream(stream);

            const totalBytes = Buffer.byteLength(content);
            expect(totalBytes).toBeGreaterThan(0);
            expect(internalMetrics.scrapeBytesGauge.getDebugValue({})).toBe(totalBytes);
            expect(content).toContain(internalMetrics.scrapeDurationGauge.name);
            expect(content).toContain(internalMetrics.scrapeBytesGauge.name);
            expect(content).toContain(internalMetrics.scrapeCount.name);
        });
    });

    describe("with internal metrics disabled", () => {
        beforeEach(() => {
            metrics = metriq({ enableInternalMetrics: false }) as MetricsImpl;
            internalMetrics = metrics.internalMetrics as InternalMetricsImpl;
            exporter = prometheusExporter(metrics);
        });

        it("should not expose internal metrics", async () => {
            const stream = exporter.generateStream();
            const content = await consumeNodeStream(stream);

            expect(internalMetrics.scrapeDurationGauge).toBeUndefined();
            expect(internalMetrics.scrapeBytesGauge).toBeUndefined();
            expect(internalMetrics.scrapeCount).toBeUndefined();
            expect(content).not.toContain("# TYPE metriq_last_scrape_duration_seconds gauge");
            expect(content).not.toContain("# TYPE metriq_last_scrape_bytes gauge");
            expect(content).not.toContain("# TYPE metriq_scrapes_total counter");
        });
    });
});
