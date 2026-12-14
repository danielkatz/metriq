# Metriq Benchmarks

Performance benchmarks comparing Metriq against prom-client.

## 🏃 Running Benchmarks

```bash
npm run bench
```

## 📊 Latest Express Benchmarks

| Cardinality | Metriq (ops/sec) | prom-client (ops/sec) | Difference |
|-------------|------------------|----------------------|------------|
| 1,000       | 667.13           | 531.43               | 1.26x      |
| 10,000      | 363.89           | 121.18               | 3.00x      |
| 100,000     | 43.04            | 8.40                 | 5.13x      |
| 500,000     | 10.53            | 1.31                 | 8.06x      |
| 1,000,000   | 5.44             | 0.63                 | 8.62x      |

## 📊 Latest Fastify Benchmarks

| Cardinality | Metriq (ops/sec) | prom-client (ops/sec) | Difference |
|-------------|------------------|----------------------|------------|
| 1,000       | 668.38           | 530.74               | 1.26x      |
| 10,000      | 347.13           | 114.73               | 3.03x      |
| 100,000     | 63.17            | 10.17                | 6.21x      |
| 500,000     | 12.21            | 1.78                 | 6.88x      |
| 1,000,000   | 5.16             | 0.71                 | 7.31x      |

> Note: Higher cardinality means more unique combinations of label values.
