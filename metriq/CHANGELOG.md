# metriq

## 0.6.0

### Minor Changes

- 7068fef: Add OpenMetrics text format exporter with automatic content negotiation. When a scrape client sends `Accept: application/openmetrics-text`, the response uses OpenMetrics format (counter `_total` suffix, `# EOF` terminator). Default remains Prometheus text format. New exports: `MetricsFormatter` interface.
- d41fc1c: Add the `Summary` instrument (`metrics.createSummary` / `registry.createSummary`) for streaming quantile estimation:

    - Built on a zero-dependency Merging t-Digest (`compression` parameter, default `100`) with bounded memory
    - Configurable `percentiles` (defaults to `[0.01, 0.05, 0.5, 0.9, 0.95, 0.99, 0.999]`; empty array `[]` tracks `_sum` and `_count` only)
    - Optional sliding time windows via `maxAgeSeconds` and `ageBuckets` (default `5`), keeping `_sum` and `_count` cumulative
    - Full Prometheus text and OpenMetrics formatting support
    - New exports: `Summary`, `SummaryOptions`, `SummaryDebugValue`

- 7068fef: Move protocol negotiation (Accept header) into core via `scrapeHandler`. Core is now usable standalone; adapters are thin "last mile" wrappers. New exports: `scrapeHandler(metrics)`, `ScrapeHandler`, `ScrapeResult`.
- c7a2d58: Make `metriq` core Web Standards-first (zero `node:*` imports) and consolidate framework integrations into built-in subpath exports targeting Node 22+:

    - `metriq`: pure JS core + Web Standards `prometheus(metrics)` (`(request?: Request) => Response`) and `scrapeHandler(metrics)` (`ReadableStream<Uint8Array>`)
    - `metriq/node`: Node.js `node:stream` fast path (`prometheus`, `scrapeHandler`, `prometheusExporter`)
    - `metriq/express`, `metriq/fastify`, `metriq/koa`, `metriq/hono`: built-in framework adapters with optional peer dependencies
    - Removed standalone `@metriq/express` and `@metriq/fastify` packages in favor of `metriq/express` and `metriq/fastify`
    - Updated `@metriq/nestjs` to use `metriq/node`

### Patch Changes

- bd83b2d: Update framework peer dependency ranges and toolchain for 2026:

    - `metriq`: add Hono v5 (`^5.0.0`) support to optional `peerDependencies`
    - `@metriq/nestjs`: add NestJS v12 (`^12.0.0`) support to `peerDependencies` and declare `engines.node >= 22.0.0`

## 0.5.0

### Minor Changes

- 46e1c0a: Encode help string

## 0.4.0

### Minor Changes

- 9e4d7c9: Properly encode values in prometheus text formatter

## 0.3.1

### Patch Changes

- d963ca7: A bit of refactoring

## 0.3.0

### Minor Changes

- 471519f: Simplified adaper implementation

## 0.2.2

### Patch Changes

- 01f4311: Add npmrc

## 0.2.1

### Patch Changes

- 3e19c7d: Publish Scoped Packages

## 0.2.0

### Minor Changes

- eb08ef5: Initial release
