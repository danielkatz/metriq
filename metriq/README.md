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
console.log(requests.getDebugValue({ method: "GET", path: "/api/users" }));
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
