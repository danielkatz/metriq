import { it, expect, describe, beforeEach, afterEach, vi } from "vitest";
import { InstrumentImpl, InstrumentOptions } from "./instrument";
import { RegistryImpl } from "../registry";
import { MetricsImpl } from "../metrics";
import { InstrumentFactory } from "./factory";
import { CounterImpl } from "./counter";
import { GaugeImpl } from "./gauge";
import { HistogramImpl } from "./histogram";

class TestInstrument extends InstrumentImpl<number> {
    constructor(name: string, description: string, options?: InstrumentOptions) {
        super(name, description, options);
    }
}

type TestInstrumentFactory = (
    factory: InstrumentFactory,
    name: string,
    description: string,
    options?: InstrumentOptions,
) => InstrumentImpl;

const instruments: [string, TestInstrumentFactory][] = [
    [
        "counter",
        (factory, name, description, options) => factory.createCounter(name, description, options) as CounterImpl,
    ],
    ["gauge", (factory, name, description, options) => factory.createGauge(name, description, options) as GaugeImpl],
    [
        "histogram",
        (factory, name, description, options) =>
            factory.createHistogram(name, description, { ...options, buckets: [1, 2, 3] }) as HistogramImpl,
    ],
];

describe.each(instruments)("Instrument: %s", (name, createInstrument) => {
    describe("Names and Duplication", () => {
        it("should create a counter with the given name and description", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry();

            // Act
            const counter = createInstrument(registry, "name", "description");

            // Assert
            expect(counter.name).toBe("name");
            expect(counter.description).toBe("description");
        });

        it("should throw error when creating counter with duplicate name in metrics root", () => {
            // Arrange
            const metrics = new MetricsImpl();
            createInstrument(metrics, "name", "description");

            // Act
            // Assert
            expect(() => createInstrument(metrics, "name", "description")).toThrowError();
        });

        it("should throw error when creating counter with duplicate name in same registry", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry();

            createInstrument(registry, "name", "description");

            // Act
            // Assert
            expect(() => createInstrument(registry, "name", "description")).toThrowError();
        });

        it("should throw error when creating counter with duplicate name across registries", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry1 = metrics.createRegistry();
            const registry2 = metrics.createRegistry();

            createInstrument(registry1, "name", "description");

            // Act
            // Assert
            expect(() => createInstrument(registry2, "name", "description")).toThrowError();
        });

        it("should throw error when creating counter with duplicate prefixed name", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry({ commonPrefix: "prefix_" });

            createInstrument(registry, "name", "description");

            // Act
            // Assert
            expect(() => createInstrument(metrics, "prefix_name", "description")).toThrowError();
        });
    });

    describe("Options", () => {
        it("should have undefined TTL when not specified", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry({});

            // Act
            const counter = createInstrument(registry, "name", "description");

            // Assert
            expect(counter.options.ttl).toBeUndefined();
        });

        it("should use ttl from options", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry();

            // Act
            const counter = createInstrument(registry, "name", "description", { ttl: 60000 });

            // Assert
            expect(counter.options.ttl).toBe(60000);
        });

        it("should use the default TTL from the registry", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry({ defaultTtl: 60000 });

            // Act
            const counter = createInstrument(registry, "name", "description");

            // Assert
            expect(counter.options.ttl).toBe(60000);
        });

        it("should use the default TTL from the root", () => {
            // Arrange
            const metrics = new MetricsImpl({ defaultTtl: 60000 });
            const registry = metrics.createRegistry();

            // Act
            const counter = createInstrument(registry, "name", "description");

            // Assert
            expect(counter.options.ttl).toBe(60000);
        });

        it("should use prefix from root", () => {
            // Arrange
            const metrics = new MetricsImpl({ commonPrefix: "prefix_" });
            const registry = metrics.createRegistry();

            // Act
            const counter = createInstrument(registry, "name", "description");

            // Assert
            expect(counter.name).toBe("prefix_name");
        });

        it("should use prefix from registry", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry({ commonPrefix: "prefix_" });

            // Act
            const counter = createInstrument(registry, "name", "description");

            // Assert
            expect(counter.name).toBe("prefix_name");
        });

        it("should use common labels from root on registry", () => {
            // Arrange
            const metrics = new MetricsImpl({ commonLabels: { key: "value" } });
            const registry = metrics.createRegistry();

            // Assert
            expect(registry.commonLabels).toEqual({ key: "value" });
        });

        it("should use common labels from registry options", () => {
            // Arrange
            const metrics = new MetricsImpl();
            const registry = metrics.createRegistry({ commonLabels: { key: "value" } });

            // Assert
            expect(registry.commonLabels).toEqual({ key: "value" });
        });
    });

    describe("removal", () => {
        it("should remove a value with empty labels", () => {
            // Arrange
            const instrument = new TestInstrument("name", "description");

            // Act
            instrument.updateValue({}, () => 3);
            instrument.remove({});

            // Assert
            expect(instrument.getValue({})).toBe(undefined);
        });

        it("should remove a value with labels", () => {
            // Arrange
            const instrument = new TestInstrument("name", "description");

            // Act
            instrument.updateValue({ key: "value" }, () => 3);
            instrument.remove({ key: "value" });

            // Assert
            expect(instrument.getValue({ key: "value" })).toBe(undefined);
        });

        it("should only remove the value with the same labels", () => {
            // Arrange
            const instrument = new TestInstrument("name", "description");

            // Act
            instrument.updateValue({ key: "value" }, () => 3);
            instrument.updateValue({ key: "value2" }, () => 5);
            instrument.remove({ key: "value" });

            // Assert
            expect(instrument.getValue({ key: "value" })).toBe(undefined);
            expect(instrument.getValue({ key: "value2" })).toBe(5);
        });

        it("should remove all values when clearing", () => {
            // Arrange
            const instrument = new TestInstrument("name", "description");

            // Act
            instrument.updateValue({ key: "value" }, () => 3);
            instrument.updateValue({ key: "value2" }, () => 5);
            instrument.removeAll();

            // Assert
            expect(instrument.getValue({ key: "value" })).toBe(undefined);
            expect(instrument.getValue({ key: "value2" })).toBe(undefined);
        });
    });
});

describe("Standalone instruments", () => {
    it("should create and use a counter without a registry", () => {
        const counter = new CounterImpl("standalone_counter", "A standalone counter");
        counter.increment({ method: "GET" });
        counter.increment({ method: "GET" }, 4);

        expect(counter.getDebugValue({ method: "GET" })).toBe(5);
        expect(counter.name).toBe("standalone_counter");
    });

    it("should create and use a gauge without a registry", () => {
        const gauge = new GaugeImpl("standalone_gauge", "A standalone gauge");
        gauge.set(42);

        expect(gauge.getDebugValue({})).toBe(42);
    });

    it("should create and use a histogram without a registry", () => {
        const histogram = new HistogramImpl("standalone_hist", "A standalone histogram", { buckets: [1, 5, 10] });
        histogram.observe(3);

        const debug = histogram.getDebugValue({});
        expect(debug).toBeDefined();
        expect(debug!.count).toBe(1);
        expect(debug!.sum).toBe(3);
    });

    it("should support TTL on standalone instruments", () => {
        vi.useFakeTimers();
        const counter = new CounterImpl("ttl_counter", "Counter with TTL", { ttl: 1000 });

        counter.increment({ key: "a" });
        expect(counter.getDebugValue({ key: "a" })).toBe(1);

        vi.advanceTimersByTime(1001);
        expect(counter.getDebugValue({ key: "a" })).toBeUndefined();

        vi.useRealTimers();
    });
});

describe("Registration", () => {
    it("should apply prefix on register", () => {
        const counter = new CounterImpl("requests", "desc");
        const registry = new RegistryImpl({ commonPrefix: "myapp_" });
        registry.register(counter);

        expect(counter.name).toBe("myapp_requests");
    });

    it("should apply default TTL on register", () => {
        const counter = new CounterImpl("requests", "desc");
        const registry = new RegistryImpl({ defaultTtl: 60000 });
        registry.register(counter);

        expect(counter.options.ttl).toBe(60000);
    });

    it("should not override instrument TTL on register", () => {
        const counter = new CounterImpl("requests", "desc", { ttl: 30000 });
        const registry = new RegistryImpl({ defaultTtl: 60000 });
        registry.register(counter);

        expect(counter.options.ttl).toBe(30000);
    });

    it("should throw on double registration", () => {
        const counter = new CounterImpl("requests", "desc");
        const registry = new RegistryImpl();
        registry.register(counter);

        const registry2 = new RegistryImpl();
        expect(() => registry2.register(counter)).toThrowError(/already registered/);
    });

    it("should throw on name conflict within registry", () => {
        const registry = new RegistryImpl();
        registry.createCounter("requests", "desc");

        const counter2 = new CounterImpl("requests", "other desc");
        expect(() => registry.register(counter2)).toThrowError(/already exists/);
    });

    it("should throw on name conflict across registries", () => {
        const metrics = new MetricsImpl();
        metrics.createCounter("requests", "desc");

        const counter2 = new CounterImpl("requests", "other desc");
        expect(() => metrics.defaultRegistry.register(counter2)).toThrowError(/already exists/);
    });
});

describe("addRegistry", () => {
    it("should add a standalone registry to root", () => {
        const metrics = new MetricsImpl();
        const registry = new RegistryImpl();
        registry.createCounter("standalone_counter", "desc");

        metrics.addRegistry(registry);

        expect(registry["_owner"]).toBe(metrics);
    });

    it("should apply root defaults to registry on addRegistry", () => {
        const metrics = new MetricsImpl({ commonPrefix: "root_", commonLabels: { env: "prod" } });
        const registry = new RegistryImpl();

        metrics.addRegistry(registry);

        expect(registry.commonLabels).toEqual({ env: "prod" });
    });

    it("should not override registry options on addRegistry", () => {
        const metrics = new MetricsImpl({ commonLabels: { env: "prod" } });
        const registry = new RegistryImpl({ commonLabels: { env: "staging" } });

        metrics.addRegistry(registry);

        expect(registry.commonLabels).toEqual({ env: "staging" });
    });

    it("should throw on double attachment", () => {
        const metrics = new MetricsImpl();
        const registry = new RegistryImpl();

        metrics.addRegistry(registry);
        expect(() => metrics.addRegistry(registry)).toThrowError(/already attached/);
    });

    it("should throw on name conflict when adding registry", () => {
        const metrics = new MetricsImpl();
        metrics.createCounter("requests", "desc");

        const registry = new RegistryImpl();
        registry.createCounter("requests", "desc");

        expect(() => metrics.addRegistry(registry)).toThrowError(/already exists/);
    });

    it("should apply root prefix to pre-registered instruments", () => {
        const registry = new RegistryImpl();
        const counter = registry.createCounter("requests", "desc");

        const metrics = new MetricsImpl({ commonPrefix: "myapp_" });
        metrics.addRegistry(registry);

        expect(counter.name).toBe("myapp_requests");
    });

    it("should apply root defaultTtl to pre-registered instruments", () => {
        const registry = new RegistryImpl();
        const counter = registry.createCounter("requests", "desc");

        const metrics = new MetricsImpl({ defaultTtl: 60000 });
        metrics.addRegistry(registry);

        expect(counter.options.ttl).toBe(60000);
    });

    it("should not override instrument TTL when applying root defaults via addRegistry", () => {
        const registry = new RegistryImpl();
        const counter = registry.createCounter("requests", "desc", { ttl: 30000 });

        const metrics = new MetricsImpl({ defaultTtl: 60000 });
        metrics.addRegistry(registry);

        expect(counter.options.ttl).toBe(30000);
    });

    it("should detect name conflict with prefixed names on addRegistry", () => {
        const metrics = new MetricsImpl({ commonPrefix: "myapp_" });
        metrics.createCounter("requests", "desc"); // becomes "myapp_requests"

        const registry = new RegistryImpl();
        registry.createCounter("requests", "desc"); // will become "myapp_requests"

        expect(() => metrics.addRegistry(registry)).toThrowError(/already exists/);
    });

    it("should not apply root prefix when registry has its own prefix", () => {
        const registry = new RegistryImpl({ commonPrefix: "svc_" });
        const counter = registry.createCounter("requests", "desc"); // "svc_requests"

        const metrics = new MetricsImpl({ commonPrefix: "myapp_" });
        metrics.addRegistry(registry);

        expect(counter.name).toBe("svc_requests");
    });
});

describe("TTL", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("should set the value and retrieve it correctly", () => {
        const instrument = new TestInstrument("name", "description", { ttl: 1000 });

        instrument.updateValue({}, () => 3);

        expect(instrument.getValue({})).toBe(3);
    });

    it("should not expire the value if ttl is not set", () => {
        const instrument = new TestInstrument("name", "description");

        instrument.updateValue({}, () => 3);
        vi.advanceTimersByTime(1001);

        expect(instrument.getValue({})).toBe(3);
    });

    it("should update the value and retrieve it correctly", () => {
        const instrument = new TestInstrument("name", "description", { ttl: 1000 });

        instrument.updateValue({}, () => 3);
        vi.advanceTimersByTime(500);
        instrument.updateValue({}, (v) => (v ?? 0) + 5);

        expect(instrument.getValue({})).toBe(8);
    });

    it("should return undefined if the value is expired", () => {
        const instrument = new TestInstrument("name", "description", { ttl: 1000 });

        instrument.updateValue({}, () => 3);
        vi.advanceTimersByTime(1001);

        expect(instrument.getValue({})).toBe(undefined);
    });

    it("should use undefined as base value when expired", () => {
        const instrument = new TestInstrument("name", "description", { ttl: 1000 });

        instrument.updateValue({}, () => 3);
        vi.advanceTimersByTime(1001);
        instrument.updateValue({}, (v) => (v ?? 0) + 5);

        expect(instrument.getValue({})).toBe(5);
    });

    it("should reset TTL when updating the value", () => {
        const instrument = new TestInstrument("name", "description", { ttl: 1000 });

        instrument.updateValue({}, () => 3);
        vi.advanceTimersByTime(600);
        instrument.updateValue({}, (v) => (v ?? 0) + 5);
        vi.advanceTimersByTime(600);

        expect(instrument.getValue({})).toBe(8);
    });
});
