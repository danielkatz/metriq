import { it, expect, describe } from "vitest";
import { Hono } from "hono";
import dedent from "dedent";
import { metriq } from "../index";
import { prometheus } from "./hono";

describe("Hono adapter (metriq/hono)", () => {
    it("should return metrics in prometheus format with correct content type and status", async () => {
        const metrics = metriq();
        const app = new Hono();
        app.get("/metrics", prometheus(metrics));

        const counter = metrics.createCounter("test_counter", "A test counter");
        counter.increment();

        const response = await app.request("/metrics");

        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe("text/plain; version=0.0.4; charset=utf-8");
        const body = await response.text();
        expect(body).toContain("# TYPE metriq_last_scrape_duration_seconds gauge");
        expect(body).toContain("# TYPE metriq_last_scrape_bytes gauge");
        expect(body).toContain("# TYPE metriq_scrapes_total counter");
        expect(body).toContain(dedent`
            # HELP test_counter A test counter
            # TYPE test_counter counter
            test_counter 1\n
        `);
    });

    it("returns OpenMetrics format when Accept header requests it", async () => {
        const metrics = metriq();
        const app = new Hono();
        app.get("/metrics", prometheus(metrics));

        const response = await app.request("/metrics", {
            headers: { Accept: "application/openmetrics-text; version=1.0.0" },
        });

        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe("application/openmetrics-text; version=1.0.0; charset=utf-8");
        const body = await response.text();
        expect(body).toContain("# EOF");
    });
});
