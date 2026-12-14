import { defineConfig } from "tsup";

export default defineConfig({
    entry: {
        index: "src/index.ts",
        node: "src/node/index.ts",
        express: "src/adapters/express.ts",
        fastify: "src/adapters/fastify.ts",
        koa: "src/adapters/koa.ts",
        hono: "src/adapters/hono.ts",
    },
    format: ["cjs", "esm"],
    dts: true,
    splitting: true,
    sourcemap: true,
    clean: true,
});
