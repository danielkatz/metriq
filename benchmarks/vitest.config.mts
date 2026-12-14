import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        fileParallelism: false,
        testTimeout: 300_000,
        benchmark: {
            include: ["src/**/*.bench.ts"],
        },
    },
});
