import { it, expect, describe } from "vitest";
import dedent from "dedent";
import { metriq, prometheus, scrapeHandler, PROMETHEUS_CONTENT_TYPE, OPENMETRICS_CONTENT_TYPE } from "../index";
import { MetricsImpl } from "../metrics";
import { InternalMetricsImpl } from "../internal-metrics";
import { consumeWebStream } from "../utils";

describe("Web ScrapeHandler & Fetch prometheus()", () => {
    describe("content negotiation", () => {
        const metrics = metriq();
        const handler = scrapeHandler(metrics);

        it("returns Prometheus content type when Accept header is absent", () => {
            const result = handler.scrape();
            expect(result.contentType).toBe(PROMETHEUS_CONTENT_TYPE);
        });

        it("returns Prometheus content type when Accept header is empty", () => {
            const result = handler.scrape("");
            expect(result.contentType).toBe(PROMETHEUS_CONTENT_TYPE);
        });

        it("returns Prometheus format for Accept text/plain", () => {
            const result = handler.scrape("text/plain");
            expect(result.contentType).toBe(PROMETHEUS_CONTENT_TYPE);
        });

        it("returns OpenMetrics format for Accept application/openmetrics-text", () => {
            const result = handler.scrape("application/openmetrics-text; version=1.0.0");
            expect(result.contentType).toBe(OPENMETRICS_CONTENT_TYPE);
        });

        it("returns OpenMetrics format for Accept application/openmetrics-text without version", () => {
            const result = handler.scrape("application/openmetrics-text");
            expect(result.contentType).toBe(OPENMETRICS_CONTENT_TYPE);
        });

        it("returns Prometheus format for Accept */*", () => {
            const result = handler.scrape("*/*");
            expect(result.contentType).toBe(PROMETHEUS_CONTENT_TYPE);
        });
    });

    describe("Web ReadableStream output", () => {
        it("returns valid Prometheus format", async () => {
            const m = metriq({ enableInternalMetrics: false });
            m.createCounter("test_counter", "A test counter").increment();
            const h = scrapeHandler(m);
            const result = h.scrape();
            const content = await consumeWebStream(result.stream);

            expect(content).toContain(dedent`
                # HELP test_counter A test counter
                # TYPE test_counter counter
                test_counter 1\n
            `);
            expect(content).not.toContain("# EOF");
        });

        it("returns valid OpenMetrics format with _total suffix and EOF", async () => {
            const m = metriq({ enableInternalMetrics: false });
            m.createCounter("test_counter", "A test counter").increment();
            const h = scrapeHandler(m);
            const result = h.scrape("application/openmetrics-text");
            expect(result.contentType).toBe(OPENMETRICS_CONTENT_TYPE);
            const content = await consumeWebStream(result.stream);

            expect(content).toContain(dedent`
                # HELP test_counter A test counter
                # TYPE test_counter counter
                test_counter_total 1\n
            `);
            expect(content.trimEnd().endsWith("# EOF")).toBe(true);
        });

        it("updates internal scrape metrics accurately", async () => {
            const m = metriq() as MetricsImpl;
            const internal = m.internalMetrics as InternalMetricsImpl;
            const h = scrapeHandler(m);

            const content = await consumeWebStream(h.scrape().stream);
            const expectedBytes = new TextEncoder().encode(content).byteLength;

            expect(internal.scrapeCount.getDebugValue({})).toBe(1);
            expect(internal.scrapeBytesGauge.getDebugValue({})).toBe(expectedBytes);
            expect(internal.scrapeDurationGauge.getDebugValue({})).not.toBeUndefined();
        });

        it("handles stream cancellation cleanly", async () => {
            const m = metriq();
            m.createCounter("cancel_counter", "A counter").increment();
            const { stream } = scrapeHandler(m).scrape();
            const reader = stream.getReader();
            await reader.read();
            await expect(reader.cancel()).resolves.toBeUndefined();
        });
    });

    describe("Fetch handler prometheus()", () => {
        it("returns a Web Standard Response with Prometheus format", async () => {
            const m = metriq();
            m.createCounter("http_requests", "Total HTTP requests").increment({ method: "GET" });

            const handler = prometheus(m);
            const response = handler(new Request("http://localhost/metrics"));

            expect(response.status).toBe(200);
            expect(response.headers.get("content-type")).toBe(PROMETHEUS_CONTENT_TYPE);
            const text = await response.text();
            expect(text).toContain('http_requests{method="GET"} 1');
        });

        it("works when called with no Request argument", async () => {
            const m = metriq({ enableInternalMetrics: false });
            m.createCounter("simple_counter", "Simple").increment();

            const handler = prometheus(m);
            const response = handler();

            expect(response.status).toBe(200);
            expect(response.headers.get("content-type")).toBe(PROMETHEUS_CONTENT_TYPE);
            expect(await response.text()).toContain("simple_counter 1");
        });

        it("negotiates OpenMetrics from Request Accept header", async () => {
            const m = metriq({ enableInternalMetrics: false });
            m.createCounter("om_counter", "OM counter").increment();

            const handler = prometheus(m);
            const response = handler(
                new Request("http://localhost/metrics", {
                    headers: { accept: "application/openmetrics-text; version=1.0.0" },
                }),
            );

            expect(response.status).toBe(200);
            expect(response.headers.get("content-type")).toBe(OPENMETRICS_CONTENT_TYPE);
            const text = await response.text();
            expect(text).toContain("om_counter_total 1");
            expect(text.trimEnd().endsWith("# EOF")).toBe(true);
        });
    });
});
