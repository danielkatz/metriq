---
"metriq": "minor"
"@metriq/nestjs": "minor"
---

Make `metriq` core Web Standards-first (zero `node:*` imports) and consolidate framework integrations into built-in subpath exports targeting Node 22+:

- `metriq`: pure JS core + Web Standards `prometheus(metrics)` (`(request?: Request) => Response`) and `scrapeHandler(metrics)` (`ReadableStream<Uint8Array>`)
- `metriq/node`: Node.js `node:stream` fast path (`prometheus`, `scrapeHandler`, `prometheusExporter`)
- `metriq/express`, `metriq/fastify`, `metriq/koa`, `metriq/hono`: built-in framework adapters with optional peer dependencies
- Removed standalone `@metriq/express` and `@metriq/fastify` packages in favor of `metriq/express` and `metriq/fastify`
- Updated `@metriq/nestjs` to use `metriq/node`
