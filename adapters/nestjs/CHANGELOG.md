# @metriq/nestjs

## 0.6.0

### Minor Changes

- 7068fef: Add OpenMetrics text format exporter with automatic content negotiation. When a scrape client sends `Accept: application/openmetrics-text`, the response uses OpenMetrics format (counter `_total` suffix, `# EOF` terminator). Default remains Prometheus text format. New exports: `MetricsFormatter` interface.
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

- Updated dependencies [7068fef]
- Updated dependencies [d41fc1c]
- Updated dependencies [7068fef]
- Updated dependencies [bd83b2d]
- Updated dependencies [c7a2d58]
    - metriq@0.6.0

## 0.5.0

### Minor Changes

- 46e1c0a: Encode help string

### Patch Changes

- Updated dependencies [46e1c0a]
    - metriq@0.5.0

## 0.4.0

### Minor Changes

- 9e4d7c9: Properly encode values in prometheus text formatter

### Patch Changes

- Updated dependencies [9e4d7c9]
    - metriq@0.4.0

## 0.3.1

### Patch Changes

- d963ca7: A bit of refactoring
- Updated dependencies [d963ca7]
    - metriq@0.3.1

## 0.3.0

### Minor Changes

- 471519f: Simplified adaper implementation

### Patch Changes

- Updated dependencies [471519f]
    - metriq@0.3.0

## 0.2.2

### Patch Changes

- 01f4311: Add npmrc
- Updated dependencies [01f4311]
    - metriq@0.2.2

## 0.2.1

### Patch Changes

- 3e19c7d: Publish Scoped Packages
- Updated dependencies [3e19c7d]
    - metriq@0.2.1

## 0.2.0

### Minor Changes

- eb08ef5: Initial release

### Patch Changes

- Updated dependencies [eb08ef5]
    - metriq@0.2.0
