import type { MetricSource } from "../collection";
import { TextFormatter } from "./text-formatter";

export class PrometheusFormatterImpl extends TextFormatter {
    constructor(source: MetricSource) {
        super(source, false);
    }
}
