import type { MetricSource } from "../collection";
import { Readable, Transform, TransformCallback, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Buffer } from "node:buffer";
import { MetricsFormatter } from "./metrics-formatter";
import { PROMETHEUS_CONTENT_TYPE, OPENMETRICS_CONTENT_TYPE } from "./content-negotiation";

export { PROMETHEUS_CONTENT_TYPE, OPENMETRICS_CONTENT_TYPE };

export interface PrometheusExporter {
    contentType: string;
    generateStream(): Readable;
    writeToStream(stream: Writable): Promise<void>;
}

export class PrometheusExporterImpl implements PrometheusExporter {
    private readonly metrics: MetricSource;
    private readonly formatter: MetricsFormatter;
    public readonly contentType: string;

    constructor(metrics: MetricSource, formatter: MetricsFormatter, contentType: string = PROMETHEUS_CONTENT_TYPE) {
        this.metrics = metrics;
        this.formatter = formatter;
        this.contentType = contentType;
    }

    public generateStream(): Readable {
        const startTime = Date.now();
        let totalBytes = 0;

        const stream = new Transform({
            transform: (chunk: string, encoding: BufferEncoding, callback: TransformCallback) => {
                totalBytes += Buffer.byteLength(chunk, encoding);
                callback(null, chunk);
            },
            flush: (callback) => {
                const fail = (error: unknown) => callback(error instanceof Error ? error : new Error(String(error)));
                let pending: void | Promise<void>;
                try {
                    pending = this.metrics.onScrape?.(totalBytes, (Date.now() - startTime) / 1000);
                } catch (error) {
                    fail(error);
                    return;
                }
                if (pending) {
                    void Promise.resolve(pending).then(() => callback(), fail);
                } else {
                    callback();
                }
            },
        });

        // Propagate source errors and stop collection when the consumer disconnects.
        void pipeline(Readable.from(this.formatter.writeMetrics()), stream).catch((error: Error) =>
            stream.destroy(error),
        );

        return stream;
    }

    public async writeToStream(stream: Writable): Promise<void> {
        await pipeline(this.generateStream(), stream);
    }
}
