---
"metriq": "minor"
---

Standalone instruments and registries with deferred attachment. Instruments (`createCounter`, `createGauge`, `createHistogram`) and registries (`createRegistry`) can now be created independently and optionally attached later via `registry.register(instrument)` and `metrics.addRegistry(registry)`. Standalone instruments are fully functional for testing via `getDebugValue()`. Common labels are now a registry-only concern, applied by formatters at export time. Includes double-registration guards and name uniqueness checks.
