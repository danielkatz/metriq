import type { MetricSource } from "../collection";
import { MetricsFormatter } from "./metrics-formatter";
import { PROMETHEUS_CONTENT_TYPE } from "./content-negotiation";

export interface WebPrometheusExporter {
    readonly contentType: string;
    generateStream(): ReadableStream<Uint8Array>;
}

export class WebPrometheusExporterImpl implements WebPrometheusExporter {
    private readonly metrics: MetricSource;
    private readonly formatter: MetricsFormatter;
    public readonly contentType: string;

    constructor(metrics: MetricSource, formatter: MetricsFormatter, contentType: string = PROMETHEUS_CONTENT_TYPE) {
        this.metrics = metrics;
        this.formatter = formatter;
        this.contentType = contentType;
    }

    public generateStream(): ReadableStream<Uint8Array> {
        const startTime = Date.now();
        let totalBytes = 0;
        const encoder = new TextEncoder();
        const iterator = this.formatter.writeMetrics();
        const metrics = this.metrics;

        return new ReadableStream<Uint8Array>({
            async pull(controller) {
                const result = await iterator.next();
                if (result.done) {
                    const pending = metrics.onScrape?.(totalBytes, (Date.now() - startTime) / 1000);
                    if (pending) await pending;
                    controller.close();
                    return;
                }
                const bytes = encoder.encode(result.value);
                totalBytes += bytes.byteLength;
                controller.enqueue(bytes);
            },
            async cancel() {
                await iterator.return?.(undefined);
            },
        });
    }
}
