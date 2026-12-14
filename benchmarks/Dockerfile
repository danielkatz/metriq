FROM node:24-slim

WORKDIR /app

# Copy root package files
COPY package*.json ./
COPY tsconfig*.json ./

# Copy workspace package.json files
COPY metriq/package*.json ./metriq/
COPY benchmarks/package*.json ./benchmarks/

# Install dependencies
RUN npm install

# Copy source files
COPY metriq ./metriq
COPY benchmarks ./benchmarks

# Build packages in correct order
RUN npm run build -w metriq
RUN npm run build -w benchmarks

WORKDIR /app/benchmarks

EXPOSE 3001

CMD ["npm", "start", "src/prometheus.ts"]
