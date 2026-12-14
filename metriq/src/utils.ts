import { Labels } from "./types";

export async function consumeAsyncStringGenerator(stream: AsyncGenerator<string>): Promise<string> {
    let data = "";

    for await (const chunk of stream) {
        data += chunk;
    }

    return data;
}

export async function consumeWebStream(stream: ReadableStream<Uint8Array>): Promise<string> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let data = "";

    for (;;) {
        const { value, done } = await reader.read();
        if (done) {
            break;
        }
        data += decoder.decode(value, { stream: true });
    }

    data += decoder.decode();
    return data;
}

export function generateKey(labels: Labels): string {
    const keys = Object.keys(labels);

    if (keys.length === 0) {
        return "";
    }

    const sortedKeys = keys.sort();
    const finalLabels = Object.fromEntries(sortedKeys.map((key) => [key, labels[key]]));

    return JSON.stringify(finalLabels);
}

export function* batchGenerator<T>(
    generator: Generator<T>,
    batchSize: number,
    formatter: (item: T) => string,
): Generator<string> {
    let batch = "";

    for (const item of generator) {
        batch += formatter(item);

        if (batch.length >= batchSize) {
            yield batch;
            batch = "";
        }
    }

    if (batch.length > 0) {
        yield batch;
    }
}

export function getLabelsAndOptionalValue(
    labelsOrValue?: number | Labels,
    maybeValue?: number,
): [Labels | undefined, number | undefined] {
    let labels: Labels | undefined;
    let value: number | undefined;

    if (typeof labelsOrValue === "number") {
        // Called as func(value)
        value = labelsOrValue;
    } else if (typeof labelsOrValue === "object") {
        // Called as func(labels) or func(labels, value)
        labels = labelsOrValue;
        if (typeof maybeValue === "number") {
            value = maybeValue;
        }
    }

    return [labels, value];
}

export function getLabelsAndRequiredValue(
    labelsOrValue?: number | Labels,
    maybeValue?: number,
): [Labels | undefined, number] {
    let labels: Labels | undefined;
    let value: number;

    if (typeof labelsOrValue === "number") {
        // Called as func(value)
        value = labelsOrValue;
    } else {
        // Called as func(labels, value)
        if (typeof maybeValue !== "number") {
            throw new Error("Value is required");
        }
        labels = labelsOrValue;
        value = maybeValue;
    }

    return [labels, value];
}
