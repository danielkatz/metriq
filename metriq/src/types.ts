type ExcludeRecord<T> = {
    [K in keyof T as string extends K ? never : K]: T[K];
};

type RequiredKeys<T extends object> = {
    [K in keyof T]-?: Record<never, never> extends Pick<T, K> ? never : K;
}[keyof T];

export type Labels = Record<string, string | undefined>;

export type RequiredLabels<T extends Labels> = T & Labels;

export type HasRequiredKeys<T extends object> = RequiredKeys<ExcludeRecord<T>> extends never ? false : true;

export type LabelArgs<T extends Labels> =
    HasRequiredKeys<T> extends true ? [labels: RequiredLabels<T>] : [labels?: RequiredLabels<T>];

export type IncrementArgs<T extends Labels> =
    HasRequiredKeys<T> extends true
        ? [labels: RequiredLabels<T>, delta?: number]
        : [delta?: number] | [labels: RequiredLabels<T>, delta?: number];

export type ObservationArgs<T extends Labels> =
    HasRequiredKeys<T> extends true
        ? [labels: RequiredLabels<T>, value: number]
        : [value: number] | [labels: RequiredLabels<T>, value: number];
