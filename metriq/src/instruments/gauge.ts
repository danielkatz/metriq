import { EMPTY_LABELS, Instrument, ScalarInstrument } from "./instrument";
import { LabelArgs, Labels, RequiredLabels, IncrementArgs, ObservationArgs } from "../types";
import { getLabelsAndOptionalValue, getLabelsAndRequiredValue } from "../utils";

export interface Gauge<T extends Labels = Labels> extends Instrument<T> {
    increment(...args: IncrementArgs<T>): void;
    decrement(...args: IncrementArgs<T>): void;
    set(...args: ObservationArgs<T>): void;
    getDebugValue(...args: LabelArgs<T>): number | undefined;
}

export class GaugeImpl<T extends Labels = Labels> extends ScalarInstrument implements Gauge<T> {
    public readonly kind = "gauge";

    public increment(...args: IncrementArgs<T>): void;
    public increment(labelsOrDelta?: number | RequiredLabels<T>, maybeDelta?: number): void {
        const [labels = EMPTY_LABELS, delta = 1] = getLabelsAndOptionalValue(labelsOrDelta, maybeDelta);
        this.updateValue(labels, (value = 0) => value + delta);
    }

    public decrement(...args: IncrementArgs<T>): void;
    public decrement(labelsOrDelta?: number | RequiredLabels<T>, maybeDelta?: number): void {
        const [labels = EMPTY_LABELS, delta = 1] = getLabelsAndOptionalValue(labelsOrDelta, maybeDelta);
        this.updateValue(labels, (value = 0) => value - delta);
    }

    public set(...args: ObservationArgs<T>): void;
    public set(labelsOrValue?: number | RequiredLabels<T>, maybeValue?: number): void {
        const [labels = EMPTY_LABELS, value] = getLabelsAndRequiredValue(labelsOrValue, maybeValue);
        this.updateValue(labels, () => value);
    }
}
