import { CounterImpl } from "../instruments/counter";
import { GaugeImpl } from "../instruments/gauge";
import { HistogramImpl } from "../instruments/histogram";
import { SummaryImpl } from "../instruments/summary";
import { MetricsImpl } from "../metrics";
import { Labels } from "../types";
import { batchGenerator } from "../utils";
import { MetricsFormatter } from "./metrics-formatter";
import { encodeNumericValue, encodeStringValue } from "./prometheus-text-utils";

const BATCH_SIZE = 40000;

export class OpenMetricsFormatterImpl implements MetricsFormatter {
    private metrics: MetricsImpl;

    constructor(metrics: MetricsImpl) {
        this.metrics = metrics;
    }

    public async *writeMetrics(): AsyncGenerator<string> {
        let isFirst = true;

        for await (const instrument of this.metrics.collect()) {
            if (isFirst) {
                isFirst = false;
            } else {
                yield "\n";
            }

            if (instrument instanceof CounterImpl) {
                yield* this.writeCounter(instrument as CounterImpl);
            } else if (instrument instanceof GaugeImpl) {
                yield* this.writeGauge(instrument as GaugeImpl);
            } else if (instrument instanceof HistogramImpl) {
                yield* this.writeHistogram(instrument as HistogramImpl);
            } else if (instrument instanceof SummaryImpl) {
                yield* this.writeSummary(instrument as SummaryImpl);
            } else {
                throw new Error(`Unknown instrument type: ${instrument.constructor.name}`);
            }
        }

        yield "# EOF\n";
    }

    private *writeCounter(counter: CounterImpl): Generator<string> {
        yield `# HELP ${counter.name} ${encodeStringValue(counter.description)}\n`;
        yield `# TYPE ${counter.name} counter\n`;

        yield* batchGenerator(
            counter.getInstrumentValues(),
            BATCH_SIZE,
            (item) => `${counter.name}_total${this.writeLabels(item.labels)} ${encodeNumericValue(item.value)}\n`,
        );
    }

    private *writeGauge(instrument: GaugeImpl): Generator<string> {
        yield `# HELP ${instrument.name} ${encodeStringValue(instrument.description)}\n`;
        yield `# TYPE ${instrument.name} gauge\n`;

        yield* batchGenerator(
            instrument.getInstrumentValues(),
            BATCH_SIZE,
            (item) => `${instrument.name}${this.writeLabels(item.labels)} ${encodeNumericValue(item.value)}\n`,
        );
    }

    private *writeHistogram(histogram: HistogramImpl): Generator<string> {
        yield `# HELP ${histogram.name} ${encodeStringValue(histogram.description)}\n`;
        yield `# TYPE ${histogram.name} histogram\n`;

        yield* batchGenerator(histogram.getInstrumentValues(), BATCH_SIZE, ({ labels, value }) => {
            const sum = encodeNumericValue(value[value.length - 1]);
            const count = encodeNumericValue(value[value.length - 2]);
            const buckets = value.slice(0, value.length - 2).map(encodeNumericValue);

            let output = "";

            for (let i = 0; i < histogram.buckets.length; i++) {
                output += `${histogram.name}_bucket${this.writeLabels({ ...labels, le: histogram.buckets[i].toString() })} ${buckets[i]}\n`;
            }

            output += `${histogram.name}_bucket${this.writeLabels({ ...labels, le: "+Inf" })} ${buckets[buckets.length - 1]}\n`;

            output += `${histogram.name}_sum${this.writeLabels(labels)} ${sum}\n`;
            output += `${histogram.name}_count${this.writeLabels(labels)} ${count}\n`;

            return output;
        });
    }

    private *writeSummary(summary: SummaryImpl): Generator<string> {
        yield `# HELP ${summary.name} ${encodeStringValue(summary.description)}\n`;
        yield `# TYPE ${summary.name} summary\n`;

        const percentiles = summary.percentiles;

        yield* batchGenerator(summary.getInstrumentValues(), BATCH_SIZE, ({ labels, value }) => {
            let output = "";

            if (percentiles.length > 0 && value.digest) {
                const quantileValues = value.digest.quantiles(percentiles);
                for (let i = 0; i < percentiles.length; i++) {
                    output += `${summary.name}${this.writeLabels({ ...labels, quantile: percentiles[i].toString() })} ${encodeNumericValue(quantileValues[i])}\n`;
                }
            }

            output += `${summary.name}_sum${this.writeLabels(labels)} ${encodeNumericValue(value.sum)}\n`;
            output += `${summary.name}_count${this.writeLabels(labels)} ${encodeNumericValue(value.count)}\n`;

            return output;
        });
    }

    private writeLabels(labels: Labels): string {
        const keys = Object.keys(labels);
        const len = keys.length;
        if (len === 0) {
            return "";
        }

        const segments = new Array<string>(len);

        for (let i = 0; i < len; i++) {
            const key = keys[i];
            const value = encodeStringValue(labels[key]);
            segments[i] = `${key}="${value}"`;
        }

        return `{${segments.join(",")}}`;
    }
}
