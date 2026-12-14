import { it, expect, describe } from "vitest";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import request from "supertest";
import dedent from "dedent";
import { metriq, PROMETHEUS_CONTENT_TYPE, OPENMETRICS_CONTENT_TYPE } from "../index";
import { prometheus, scrapeHandler } from "./index";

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

describe("Node subpath (metriq/node)", () => {
    describe("scrapeHandler", () => {
        it("returns Prometheus stream by default", async () => {
            const m = metriq({ enableInternalMetrics: false });
            m.createCounter("test_counter", "A test counter").increment();

            const result = scrapeHandler(m).scrape();
            expect(result.contentType).toBe(PROMETHEUS_CONTENT_TYPE);
            const content = await consumeNodeStream(result.stream);
            expect(content).toContain(dedent`
                # HELP test_counter A test counter
                # TYPE test_counter counter
                test_counter 1\n
            `);
            expect(content).not.toContain("# EOF");
        });

        it("returns OpenMetrics stream when Accept header requests it", async () => {
            const m = metriq({ enableInternalMetrics: false });
            m.createCounter("test_counter", "A test counter").increment();

            const result = scrapeHandler(m).scrape("application/openmetrics-text");
            expect(result.contentType).toBe(OPENMETRICS_CONTENT_TYPE);
            const content = await consumeNodeStream(result.stream);
            expect(content).toContain("test_counter_total 1");
            expect(content.trimEnd().endsWith("# EOF")).toBe(true);
        });
    });

    describe("prometheus() with node:http", () => {
        it("serves Prometheus format over node:http", async () => {
            const m = metriq();
            m.createCounter("node_counter", "Node counter").increment();
            const server = createServer(prometheus(m));

            const response = await request(server).get("/metrics");
            expect(response.status).toBe(200);
            expect(response.header["content-type"]).toBe(PROMETHEUS_CONTENT_TYPE);
            expect(response.text).toContain("node_counter 1");
            expect(response.text).toContain("# TYPE metriq_scrapes_total counter");
        });

        it("serves OpenMetrics format when Accept header requests it", async () => {
            const m = metriq();
            const server = createServer(prometheus(m));

            const response = await request(server)
                .get("/metrics")
                .set("Accept", "application/openmetrics-text; version=1.0.0");

            expect(response.status).toBe(200);
            expect(response.header["content-type"]).toBe(OPENMETRICS_CONTENT_TYPE);
            expect(response.text).toContain("# EOF");
        });
    });
});
