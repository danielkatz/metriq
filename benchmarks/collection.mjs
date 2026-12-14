// node benchmarks/collection.mjs [path/to/dist/index.mjs]
import { pathToFileURL } from "node:url";
const entry = process.argv[2] ? pathToFileURL(process.argv[2]) : "metriq";
const { metriq, prometheus } = await import(entry);

async function measure(name, fn) {
    const samples = [];
    for (let i = 0; i < 14; i++) {
        const start = performance.now();
        await fn();
        if (i >= 3) samples.push(performance.now() - start);
    }
    const median = samples.sort((a, b) => a - b)[5];
    console.log(name, median.toFixed(2), "ms");
}

for (const [name, options, labels] of [
    ["unlabeled", {}, undefined],
    ["one label", {}, { route: "abc" }],
    ["two labels plus common", { commonLabels: { app: "a" } }, { route: "abc", method: "GET" }],
]) {
    const counter = metriq().createCounter("test", "help", options);
    await measure("200k increments, " + name, () => {
        for (let i = 0; i < 200_000; i++) counter.increment(labels);
    });
}

for (const [kind, count] of [
    ["counter", 100_000],
    ["histogram", 10_000],
    ["summary", 5_000],
]) {
    const metrics = metriq({ enableInternalMetrics: false });
    const instrument =
        kind === "counter"
            ? metrics.createCounter("test", "help")
            : kind === "histogram"
              ? metrics.createHistogram("test", "help")
              : metrics.createSummary("test", "help");
    for (let i = 0; i < count; i++) {
        const labels = { key: String(i) };
        if (kind === "counter") instrument.increment(labels);
        else instrument.observe(labels, 0.5);
    }
    const scrape = prometheus(metrics);
    await measure(`Scrape ${count} ${kind} series`, async () => {
        const response = scrape();
        let bytes = 0;
        for await (const chunk of response.body) bytes += chunk.length;
        if (!bytes) throw new Error("Empty scrape");
    });
}
