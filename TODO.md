# TODO

## Roadmap for 1.0.0

- [ ] The API should be largely compatible with prom-client
    - [ ] Instruments
        - [x] Counter
        - [x] Gauge
        - [x] Histogram
        - [ ] Summary
    - [x] collect callback
    - [x] typed labels
    - [x] clear/reset
    - [ ] validation
    - [x] escaping
- [x] Support massive amount of metrics
    - [x] Performance
    - [x] Streaming writer
- [x] TTL for metrics
- [x] Dynamic labels
- [x] Default common prefix
- [x] Default labels
- [x] Internal metrics
    - [x] Exposure bytes and duration
    - [x] Sample count
- [x] Adapters & Framework Integrations
    - [x] Web Standards (Fetch API / ReadableStream)
    - [x] Node HTTP (`metriq/node`)
    - [x] Express (`metriq/express`)
    - [x] Fastify (`metriq/fastify`)
    - [x] Koa (`metriq/koa`)
    - [x] Hono (`metriq/hono`)
    - [x] NestJS (`@metriq/nestjs`)
- [ ] Documentation
    - [x] README
    - [x] Examples
    - [ ] API Docs
