export const PROMETHEUS_CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8";
export const OPENMETRICS_CONTENT_TYPE = "application/openmetrics-text; version=1.0.0; charset=utf-8";

export function negotiateFormat(acceptHeader?: string | null): string {
    if (!acceptHeader || acceptHeader.trim() === "") {
        return PROMETHEUS_CONTENT_TYPE;
    }
    if (/application\/openmetrics-text/i.test(acceptHeader)) {
        return OPENMETRICS_CONTENT_TYPE;
    }
    return PROMETHEUS_CONTENT_TYPE;
}
