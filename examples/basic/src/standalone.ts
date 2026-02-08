/* eslint-disable @typescript-eslint/no-unused-vars */
import { createCounter, createGauge, createHistogram, createRegistry, metriq } from "metriq";

// Standalone instruments — fully functional without a registry.
// Useful for unit testing or deferred registration.

type RequestLabels = { method: string; path: string };

const requests = createCounter<RequestLabels>("http_requests_total", "Total HTTP requests");
const latency = createHistogram("http_request_duration_seconds", "Request duration", {
    buckets: [0.01, 0.05, 0.1, 0.5, 1],
});
const activeConnections = createGauge("http_active_connections", "Active connections");

// Use them immediately — no registry needed
requests.increment({ method: "GET", path: "/api/users" });
latency.observe(0.042);
activeConnections.set(5);

// Inspect values directly (great for tests)
console.log(requests.getDebugValue({ method: "GET", path: "/api/users" })); // 1
console.log(latency.getDebugValue({})); // { buckets: ..., count: 1, sum: 0.042 }
console.log(activeConnections.getDebugValue({})); // 5

// Register into a registry to make them scrapable
const registry = createRegistry({ commonPrefix: "myapp_" });
registry.register(requests); // name becomes "myapp_http_requests_total"
registry.register(latency);
registry.register(activeConnections);

// Attach the registry to a root to expose via Prometheus
const metrics = metriq();
metrics.addRegistry(registry);
