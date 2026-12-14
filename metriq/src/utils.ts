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

export function generateKey(labels: Labels, common?: Readonly<Labels>): string {
    const keys = Object.keys(labels);
    // Common labels are fixed per instrument. Only overrides contribute to the key.
    if (common) {
        let length = 0;
        for (const name of keys) {
            if (common[name] !== (labels[name] ?? "")) keys[length++] = name;
        }
        keys.length = length;
    }

    // Length prefixes allow arbitrary label names and values without JSON escaping.
    // Undefined labels render as empty strings in both text formats.
    if (keys.length === 0) return "";
    if (keys.length === 1) {
        const name = keys[0];
        return "1:" + name.length + ":" + name + (labels[name] ?? "");
    }
    keys.sort();
    let key = keys.length + ":";
    for (const name of keys) {
        const value = labels[name] ?? "";
        key += name.length + ":" + name + value.length + ":" + value;
    }
    return key;
}

export function* batchGenerator<T>(
    generator: Iterable<T>,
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
