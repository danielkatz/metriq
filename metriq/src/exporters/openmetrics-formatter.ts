import type { MetricSource } from "../collection";
import { TextFormatter } from "./text-formatter";

export class OpenMetricsFormatterImpl extends TextFormatter {
    constructor(source: MetricSource) {
        super(source, true);
    }
}
