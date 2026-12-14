# metriq

[![npm version](https://img.shields.io/npm/v/metriq.svg)](https://www.npmjs.com/package/metriq)
[![License](https://img.shields.io/npm/l/metriq.svg)](https://www.npmjs.com/package/metriq)

A high-performance TypeScript metrics collection library designed for heavy workloads. Metriq provides a modern, type-safe API for collecting and exposing metrics with exceptional performance characteristics across Node.js and Web Standards runtimes.

## ⚡ Performance

- **8x faster** than prom-client when exposing 1M timeseries
- **High Performance**: Optimized for millions of timeseries
- **Non-blocking**: All operations are non-blocking by design
- **Memory Efficient**: Streaming metrics prevent memory spikes

## 🔑 Key Features

- **Web Standards First**: Zero Node.js dependencies in the root entry point (`Request` / `Response` / `ReadableStream`)
- **Built-in Framework Subpaths**: `metriq/node`, `metriq/express`, `metriq/fastify`, `metriq/koa`, `metriq/hono`
- **TTL Support**: Supports removal of least recently used timeseries
- **Dynamic Labels**: Supports optional labels on the fly
- **Testable Design**: No singletons, simple access to metric values
- **OpenMetrics Support**: Automatic content negotiation between Prometheus and OpenMetrics formats

## 📦 Installation

```bash
npm install metriq
```

## 🚀 Quick Start

```typescript
import express from "express";
import { metriq } from "metriq";
import { prometheus } from "metriq/express";

// Initialize metrics
const metrics = metriq({
    // Automatically remove timeseries not updated in 1 hour
    defaultTtl: 3600000,
});

// Create a counter with typed labels
type RequestLabels = {
    method: string;
    path: string;
};

const requests = metrics.createCounter<RequestLabels>("http_requests_total", "Total HTTP requests");

// Dynamic labels - no pre-registration needed
requests.increment({
    method: "GET",
    path: "/api/users",
    status: "200", // Additional label on the fly
});

// Create Express app and expose metrics
const app = express();
app.get("/metrics", prometheus(metrics));
app.listen(3000);

// Access metric values (great for testing)
console.log(requests.getDebugValue({ method: "GET", path: "/api/users", status: "200" }));
```

## 🌐 Framework Integrations

Every entry point exports `prometheus(metrics)` returning the idiomatic handler for that runtime or framework.

### Web Standards (`metriq`)

`prometheus(metrics)` returns `(request?: Request) => Response` backed by a pull-based `ReadableStream<Uint8Array>`, with zero `node:*` imports.

```typescript
import { metriq, prometheus } from "metriq";

const metrics = metriq();
const handleMetrics = prometheus(metrics);

// Next.js App Router (app/metrics/route.ts)
export const GET = handleMetrics;

// SvelteKit / Astro
export const GET = ({ request }: { request: Request }) => handleMetrics(request);

// Remix / React Router
export const loader = ({ request }: { request: Request }) => handleMetrics(request);

// Elysia
app.get("/metrics", ({ request }) => handleMetrics(request));

// Bun.serve / Deno.serve / Cloudflare Workers
export default {
    fetch(request: Request) {
        if (new URL(request.url).pathname === "/metrics") {
            return handleMetrics(request);
        }
        return new Response("Not Found", { status: 404 });
    },
};
```

### Hono (`metriq/hono`)

Runtime-universal (uses Web Streams — works on Cloudflare Workers, Deno, Bun, and Node.js):

```typescript
import { Hono } from "hono";
import { metriq } from "metriq";
import { prometheus } from "metriq/hono";

const metrics = metriq();
const app = new Hono();
app.get("/metrics", prometheus(metrics));
```

### Node.js `http` (`metriq/node`)

Uses `node:stream` `Readable` directly for maximum throughput:

```typescript
import { createServer } from "node:http";
import { metriq } from "metriq";
import { prometheus } from "metriq/node";

const metrics = metriq();
createServer(prometheus(metrics)).listen(3000);
```

### Express (`metriq/express`)

```typescript
import express from "express";
import { metriq } from "metriq";
import { prometheus } from "metriq/express";

const metrics = metriq();
const app = express();
app.get("/metrics", prometheus(metrics));
```

### Fastify (`metriq/fastify`)

```typescript
import Fastify from "fastify";
import { metriq } from "metriq";
import { prometheus } from "metriq/fastify";

const metrics = metriq();
const app = Fastify();
app.get("/metrics", prometheus(metrics));
```

### Koa (`metriq/koa`)

```typescript
import Koa from "koa";
import { metriq } from "metriq";
import { prometheus } from "metriq/koa";

const metrics = metriq();
const app = new Koa();
app.use(prometheus(metrics));
```

### NestJS (`@metriq/nestjs`)

For NestJS dependency injection, install the dedicated [`@metriq/nestjs`](../adapters/nestjs/README.md) package.

### Custom Adapters (`scrapeHandler`)

For any other framework, create a handler with `scrapeHandler(metrics)` and call `.scrape(acceptHeader)` per request for automatic Prometheus/OpenMetrics content negotiation and streaming:

- `import { scrapeHandler } from "metriq"` — `scrapeHandler(metrics).scrape(acceptHeader)` returns `{ contentType, stream: ReadableStream<Uint8Array> }`
- `import { scrapeHandler } from "metriq/node"` — `scrapeHandler(metrics).scrape(acceptHeader)` returns `{ contentType, stream: Readable }`

```typescript
const handler = scrapeHandler(metrics);
const { contentType, stream } = handler.scrape(acceptHeader);
```

## 📊 Instruments

### Counter

Monotonically increasing counter.

```typescript
const counter = metrics.createCounter("counter", "help text");

// Increment without labels
counter.increment();
counter.increment(5);

// Increment with labels
counter.increment({ path: "/api" });
counter.increment({ path: "/api" }, 5);

// Remove specific metric
counter.remove({ path: "/api" });

// Remove all metrics
counter.removeAll();
```

### Gauge

Single numeric value that can go up and down.

```typescript
const gauge = metrics.createGauge("gauge", "help text");

// Set/increment without labels
gauge.set(42);
gauge.increment();
gauge.increment(5);

// Set/increment with labels
gauge.set({ service: "api" }, 42);
gauge.increment({ service: "api" });
gauge.increment({ service: "api" }, 5);

// Remove/clear
gauge.remove({ service: "api" });
gauge.removeAll();
```

### Histogram

Samples observations in buckets.

```typescript
const histogram = metrics.createHistogram("histogram", "help text", {
    buckets: [0.1, 0.5, 1, 2, 5],
});

// Observe without labels
histogram.observe(0.123);

// Observe with labels
histogram.observe({ status: "200" }, 0.123);

// Remove/clear
histogram.remove({ status: "200" });
histogram.removeAll();
```

### Summary

Calculates streaming quantiles over observations using a zero-dependency merging t-digest, with optional sliding time windows.

```typescript
const summary = metrics.createSummary("request_duration_seconds", "help text", {
    percentiles: [0.5, 0.9, 0.99],
    // Optional sliding window (omit for cumulative quantiles)
    maxAgeSeconds: 600,
    ageBuckets: 5,
});

// Observe without labels
summary.observe(0.123);

// Observe with labels
summary.observe({ status: "200" }, 0.123);

// Remove/clear
summary.remove({ status: "200" });
summary.removeAll();
```

## 🔧 Configuration

```typescript
const metrics = metriq({
    // Common prefix for all metrics
    commonPrefix: "myapp_",

    // Default labels added to all metrics
    commonLabels: { app: "api", env: "prod" },

    // Default TTL for all metrics
    defaultTtl: 3600000,

    // Enable internal metrics
    enableInternalMetrics: true,
});
```

## 📊 Registry

```typescript
const registry = metrics.createRegistry({
    // Common prefix for all metrics in this registry
    commonPrefix: "myapp_",

    // Default labels added to all metrics in this registry
    commonLabels: { app: "api", env: "prod" },

    // Default TTL for all metrics in this registry
    defaultTtl: 3600000,
});

// Create a counter in the registry
registry.createCounter("counter", "help text");
```

## Custom instruments and unit tests

A composite instrument is a function that accepts an `InstrumentFactory`. Both
`metriq()` and a registry implement it. Create the composite once per registry
and reuse it across requests.

```typescript
import { metriq, type InstrumentFactory } from "metriq";

function createJobMetrics(factory: InstrumentFactory) {
    const completed = factory.createCounter<{ result: "ok" | "error" }>("jobs", "Completed jobs");
    const duration = factory.createHistogram("job_duration_seconds", "Job duration in seconds");

    return {
        completed,
        duration,
        finish(result: "ok" | "error", seconds: number) {
            completed.increment({ result });
            duration.observe(seconds);
        },
    };
}

const metrics = metriq();
const jobs = createJobMetrics(metrics.createRegistry({ commonPrefix: "worker_" }));
jobs.finish("ok", 0.42);
```

Each test can use a fresh instance. With no required labels, `getDebugValue()` and
`remove()` target the series with only the configured defaults. Otherwise, supply
the same labels you recorded, including any extra dynamic labels.

```typescript
import { expect, it } from "vitest";

it("records failed jobs", () => {
    const jobs = createJobMetrics(metriq());
    jobs.finish("error", 2.5);
    expect(jobs.completed.getDebugValue({ result: "error" })).toBe(1);
    expect(jobs.duration.getDebugValue()).toMatchObject({ count: 1, sum: 2.5 });
});
```

For a test double, a service that only records completions can accept
`Pick<ReturnType<typeof createJobMetrics>, "finish">`. For a value sampled on demand,
`const unsubscribe = metrics.addCollectCallback(callback)` runs the callback before
each collection. Call `unsubscribe()` to stop sampling. Removing series or callbacks
leaves the instrument names registered.

All registries on one metrics instance share a namespace. Generated sample names
such as `job_duration_seconds_count` and the OpenMetrics counter suffix `_total`
are reserved too. A series expires when its TTL in milliseconds elapses. Reading,
updating or iterating that series removes expired data.

## Custom exporters and HTTP adapters

Use `MetricSource` to consume structured data. Collection awaits callbacks and
yields families lazily. Iterate each family's points during collection. The data
is read-only and a scrape is not an atomic snapshot across families.

```typescript
import type { MetricSource } from "metriq";

async function logHistograms(source: MetricSource) {
    for await (const family of source.collect()) {
        if (family.kind !== "histogram") continue;
        for (const { labels, value } of family.points()) {
            console.log(family.name, labels, value.count, value.sum);
            family.buckets.forEach((bound, i) => console.log(bound, value.counts[i]));
        }
    }
}
```

The histogram's `count` includes observations above the largest finite bucket.
Summary values pair `value.quantiles[i]` with `family.percentiles[i]`. A custom
source can implement `collect()` and optionally `onScrape(bytes, durationSeconds)`.
Both Web and Node streams wait for the hook to finish. If it throws or returns
a rejected promise, the stream reports the error to the consumer.

For an HTTP adapter, accept a `ScrapeHandler` so a unit test can supply a small
stand-in. Construct it once with `scrapeHandler(metrics)`. Forward the incoming
Accept header and return the negotiated content type and stream unchanged.

```typescript
import type { ScrapeHandler } from "metriq";

function makeRoute(handler: ScrapeHandler) {
    return (request: Request) => {
        const { stream, contentType } = handler.scrape(request.headers.get("accept"));
        return new Response(stream, { headers: { "Content-Type": contentType } });
    };
}
```

Use `scrapeHandler` from `metriq/node` for a Node readable stream.
