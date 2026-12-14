---
"metriq": minor
---

Export InstrumentFactory for composite instruments and MetricSource for lazy, structured collection. Web, Node and framework adapters accept structural sources. Collection callbacks return an unsubscribe function.

Correct histogram debug values, +Inf buckets and sample accounting. Expire stale series on collection and deduplicate matching common labels.

Optional label values and removal now respect the declared label types. Registries reject collisions with generated sample names and reserved labels. Custom Metrics implementations must provide collect() and return an unsubscribe function from addCollectCallback().
