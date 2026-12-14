---
"metriq": "minor"
---

Add the `Summary` instrument (`metrics.createSummary` / `registry.createSummary`) for streaming quantile estimation:

- Built on a zero-dependency Merging t-Digest (`compression` parameter, default `100`) with bounded memory
- Configurable `percentiles` (defaults to `[0.01, 0.05, 0.5, 0.9, 0.95, 0.99, 0.999]`; empty array `[]` tracks `_sum` and `_count` only)
- Optional sliding time windows via `maxAgeSeconds` and `ageBuckets` (default `5`), keeping `_sum` and `_count` cumulative
- Full Prometheus text and OpenMetrics formatting support
- New exports: `Summary`, `SummaryOptions`, `SummaryDebugValue`
