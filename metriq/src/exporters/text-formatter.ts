import type { CollectedMetric, MetricSource, MetricPoint, HistogramValue, SummaryValue } from "../collection";
import type { Labels } from "../types";
import { batchGenerator } from "../utils";
import type { MetricsFormatter } from "./metrics-formatter";
import { encodeNumericValue, encodeStringValue } from "./prometheus-text-utils";

const BATCH_SIZE = 40000;

function writeLabels(labels: Labels): string {
    let text = "";
    for (const key of Object.keys(labels)) {
        text += (text ? "," : "{") + key + '="' + encodeStringValue(labels[key]) + '"';
    }
    return text ? text + "}" : "";
}

function* writeFamily(metric: CollectedMetric, openMetrics: boolean): Generator<string> {
    const { name, description, kind } = metric;
    yield `# HELP ${name} ${encodeStringValue(description)}\n`;
    yield `# TYPE ${name} ${kind}\n`;

    switch (kind) {
        case "counter":
        case "gauge": {
            const sample = openMetrics && kind === "counter" ? name + "_total" : name;
            yield* batchGenerator(
                metric.points(),
                BATCH_SIZE,
                ({ labels, value }) => `${sample}${writeLabels(labels)} ${encodeNumericValue(value)}\n`,
            );
            break;
        }
        case "histogram":
        case "summary": {
            const histogram = kind === "histogram";
            const bounds = histogram ? metric.buckets : metric.percentiles;
            const label = histogram ? "le" : "quantile";
            const sample = histogram ? name + "_bucket" : name;
            const suffixes = bounds.map((bound) => `${label}="${bound}"} `);
            yield* batchGenerator<MetricPoint<HistogramValue | SummaryValue>>(
                metric.points(),
                BATCH_SIZE,
                ({ labels, value }) => {
                    const formatted = writeLabels(labels);
                    const prefix = sample + (formatted ? formatted.slice(0, -1) + "," : "{");
                    const values = "counts" in value ? value.counts : value.quantiles;
                    let output = "";
                    for (let i = 0; i < suffixes.length; i++) {
                        output += prefix + suffixes[i] + encodeNumericValue(values[i]) + "\n";
                    }
                    const count = encodeNumericValue(value.count);
                    if (histogram) output += prefix + 'le="+Inf"} ' + count + "\n";
                    output += `${name}_sum${formatted} ${encodeNumericValue(value.sum)}\n`;
                    output += `${name}_count${formatted} ${count}\n`;
                    return output;
                },
            );
            break;
        }
        default:
            kind satisfies never;
    }
}

export class TextFormatter implements MetricsFormatter {
    constructor(
        private readonly source: MetricSource,
        private readonly openMetrics: boolean,
    ) {}

    public async *writeMetrics(): AsyncGenerator<string> {
        let first = true;
        for await (const metric of this.source.collect()) {
            if (!first) yield "\n";
            first = false;
            yield* writeFamily(metric, this.openMetrics);
        }
        if (this.openMetrics) yield "# EOF\n";
    }
}
