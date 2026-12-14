import { it, expect, describe } from "vitest";
import Koa from "koa";
import request from "supertest";
import dedent from "dedent";
import { metriq } from "../index";
import { prometheus } from "./koa";

describe("Koa adapter (metriq/koa)", () => {
    it("should return metrics in prometheus format with correct content type and status", async () => {
        const metrics = metriq();
        const app = new Koa();
        app.use(prometheus(metrics));

        const counter = metrics.createCounter("test_counter", "A test counter");
        counter.increment();

        const server = app.listen(0);
        try {
            const response = await request(server).get("/metrics");

            expect(response.status).toBe(200);
            expect(response.header["content-type"]).toBe("text/plain; version=0.0.4; charset=utf-8");
            expect(response.text).toContain("# TYPE metriq_last_scrape_duration_seconds gauge");
            expect(response.text).toContain("# TYPE metriq_last_scrape_bytes gauge");
            expect(response.text).toContain("# TYPE metriq_scrapes_total counter");
            expect(response.text).toContain(dedent`
                # HELP test_counter A test counter
                # TYPE test_counter counter
                test_counter 1\n
            `);
        } finally {
            server.close();
        }
    });

    it("returns OpenMetrics format when Accept header requests it", async () => {
        const metrics = metriq();
        const app = new Koa();
        app.use(prometheus(metrics));

        const server = app.listen(0);
        try {
            const response = await request(server)
                .get("/metrics")
                .set("Accept", "application/openmetrics-text; version=1.0.0");

            expect(response.status).toBe(200);
            expect(response.header["content-type"]).toBe("application/openmetrics-text; version=1.0.0; charset=utf-8");
            expect(response.text).toContain("# EOF");
        } finally {
            server.close();
        }
    });
});
