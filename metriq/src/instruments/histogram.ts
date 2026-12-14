import { EMPTY_LABELS, Instrument, InstrumentContext, InstrumentImpl, InstrumentOptions } from "./instrument";
import { LabelArgs, Labels, RequiredLabels, ObservationArgs } from "../types";
import { getLabelsAndRequiredValue } from "../utils";

export type HistogramOptions = InstrumentOptions & {
    buckets: Readonly<number[]>;
};

export type HistogramDebugValue = {
    buckets: ReadonlyMap<number, number>;
    sum: number;
    count: number;
};

const DEFAULT_BUCKETS = Object.freeze([0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]);

export interface Histogram<T extends Labels = Labels> extends Instrument<T> {
    observe(...args: ObservationArgs<T>): void;
    getDebugValue(...args: LabelArgs<T>): Readonly<HistogramDebugValue> | undefined;
}

export class HistogramImpl<T extends Labels = Labels> extends InstrumentImpl<number[]> implements Histogram<T> {
    public readonly buckets: Readonly<number[]>;

    public readonly kind = "histogram";

    constructor(name: string, description: string, context: InstrumentContext, options?: Partial<HistogramOptions>) {
        super(name, description, context, options);
        this.buckets = DEFAULT_BUCKETS;

        if (options?.buckets) {
            if (!Array.isArray(options.buckets)) {
                throw new Error("Buckets must be an array");
            }

            if (options.buckets.length === 0) {
                throw new Error("Buckets must be an array of numbers");
            }

            if (options.buckets.some((b) => typeof b !== "number" || b <= 0)) {
                throw new Error("Buckets must be an array of positive numbers");
            }

            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
            this.buckets = Object.freeze([...options.buckets]);
        }

        this.componentsCount = this.buckets.length + 3;
    }

    public observe(...args: ObservationArgs<T>): void;
    public observe(labelsOrValue?: number | RequiredLabels<T>, maybeValue?: number): void {
        const [labels = EMPTY_LABELS, value] = getLabelsAndRequiredValue(labelsOrValue, maybeValue);

        this.updateValue(labels, (values) => {
            if (typeof values === "undefined") {
                values = new Array(this.buckets.length + 2).fill(0);
            }

            for (let i = 0; i < this.buckets.length; i++) {
                if (value <= this.buckets[i]) {
                    values[i]++;
                }
            }

            values[this.buckets.length]++; // +Inf bucket
            values[this.buckets.length + 1] += value; // sum

            return values;
        });
    }

    protected override validateLabels(labels: Labels): void {
        super.validateLabels(labels);
        if ("le" in labels) throw new Error("Label le is reserved");
    }

    private readValue(values: number[]) {
        const n = this.buckets.length;
        return { counts: values.slice(0, n), count: values[n], sum: values[n + 1] };
    }

    public *points() {
        for (const { labels, value } of this.getInstrumentValues()) {
            yield { labels, value: this.readValue(value) };
        }
    }

    public getDebugValue(labels: Labels = EMPTY_LABELS): Readonly<HistogramDebugValue> | undefined {
        const values = super.getValue(labels);
        if (typeof values === "undefined") {
            return undefined;
        }

        const { counts, count, sum } = this.readValue(values);
        const buckets = new Map<number, number>();
        for (let i = 0; i < this.buckets.length; i++) {
            buckets.set(this.buckets[i], counts[i]);
        }

        return {
            buckets: buckets,
            sum,
            count,
        };
    }
}
