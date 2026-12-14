import { EMPTY_LABELS, Instrument, ScalarInstrument } from "./instrument";
import { LabelArgs, Labels, RequiredLabels, IncrementArgs } from "../types";
import { getLabelsAndOptionalValue } from "../utils";

export interface Counter<T extends Labels = Labels> extends Instrument<T> {
    increment(...args: IncrementArgs<T>): void;
    getDebugValue(...args: LabelArgs<T>): number | undefined;
}

export class CounterImpl<T extends Labels = Labels> extends ScalarInstrument implements Counter<T> {
    public readonly kind = "counter";

    public increment(...args: IncrementArgs<T>): void;
    public increment(labelsOrDelta?: number | RequiredLabels<T>, maybeDelta?: number): void {
        const [labels = EMPTY_LABELS, delta = 1] = getLabelsAndOptionalValue(labelsOrDelta, maybeDelta);
        this.updateValue(labels, (value = 0) => value + delta);
    }
}
