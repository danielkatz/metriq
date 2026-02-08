import { Instrument, InstrumentImpl, InstrumentOptions } from "./instrument";
import { HasRequiredKeys, Labels, RequiredLabels } from "../types";
import { getLabelsAndOptionalValue } from "../utils";

interface BaseCounter<T extends Labels> extends Instrument {
    getDebugValue(labels: RequiredLabels<T>): number | undefined;
}

interface CounterWithRequiredLabels<T extends Labels> extends BaseCounter<T> {
    increment(labels: RequiredLabels<T>): void;
    increment(labels: RequiredLabels<T>, delta: number): void;
}

interface CounterWithOptionalLabels extends CounterWithRequiredLabels<Labels> {
    increment(): void;
    increment(delta: number): void;
    increment(labels: Labels): void;
    increment(labels: Labels, delta: number): void;
}

export type Counter<T extends Labels = Labels> =
    HasRequiredKeys<T> extends true ? CounterWithRequiredLabels<T> : CounterWithOptionalLabels;

export class CounterImpl<T extends Labels = Labels>
    extends InstrumentImpl<number>
    implements CounterWithOptionalLabels
{
    constructor(name: string, description: string, options?: InstrumentOptions) {
        super(name, description, options);
    }

    public increment(): void;
    public increment(delta: number): void;
    public increment(labels: RequiredLabels<T>): void;
    public increment(labels: RequiredLabels<T>, delta: number): void;
    public increment(labelsOrDelta?: number | RequiredLabels<T>, maybeDelta?: number): void {
        const [labels = {}, delta = 1] = getLabelsAndOptionalValue(labelsOrDelta, maybeDelta);
        this.updateValue(labels, (value = 0) => value + delta);
    }

    public getValue(labels: RequiredLabels<T>): number | undefined {
        return super.getValue(labels);
    }

    public getDebugValue(labels: RequiredLabels<T>): number | undefined {
        return super.getValue(labels);
    }
}
