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

- **Web Standards & Multi-Framework**: Zero Node dependencies in core; works out of the box with Fetch API runtimes and includes built-in subpaths for Node, Express, Fastify, Koa, and Hono
- **TTL Support**: Supports removal of least recently used timeseries
- **Dynamic Labels**: Supports optional labels on the fly
- **Testable Design**: No singletons, simple access to metric values
- **OpenMetrics Support**: Automatic content negotiation between Prometheus and OpenMetrics formats

## 📚 Packages

- [`metriq`](metriq/README.md) - Core metrics library + built-in integrations (`metriq`, `metriq/node`, `metriq/express`, `metriq/fastify`, `metriq/koa`, `metriq/hono`)
- [`@metriq/nestjs`](adapters/nestjs/README.md) - NestJS DI module adapter

## 📦 Usage

```bash
npm install metriq

# Optional: NestJS module adapter
npm install @metriq/nestjs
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

### Web Standards (Next.js, Hono, Elysia, SvelteKit, Astro, Deno, Bun, Workers)

```typescript
import { metriq, prometheus } from "metriq";

const metrics = metriq();
const handleMetrics = prometheus(metrics);

// Next.js App Router (app/metrics/route.ts)
export const GET = handleMetrics;

// Hono (or use `import { prometheus } from "metriq/hono"`)
app.get("/metrics", (c) => handleMetrics(c.req.raw));

// Elysia
app.get("/metrics", ({ request }) => handleMetrics(request));

// SvelteKit / Astro
export const GET = ({ request }: { request: Request }) => handleMetrics(request);

// Remix / React Router
export const loader = ({ request }: { request: Request }) => handleMetrics(request);
```

See [`metriq/README.md`](metriq/README.md) for Node `http`, Fastify, Koa, Hono, and custom adapter examples.

## 🛠️ Development

This repository uses npm workspaces (targeting Node 22+). To get started:

```bash
# Install dependencies
npm install

# Build all packages
npm run build

# Run tests
npm test
```

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request. For major changes, please open an issue first to discuss what you would like to change.

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a new Pull Request

## 📄 License

MIT
