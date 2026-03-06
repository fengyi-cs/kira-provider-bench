# Multi-stage build for minimal image size
FROM oven/bun:1 AS builder

WORKDIR /app

# Copy dependency files
COPY package.json bun.lock ./

# Install dependencies
RUN bun install --frozen-lockfile

# Copy source code
COPY . .

# Build frontend and backend binary
RUN bun run build

# Production stage
FROM debian:bookworm-slim

WORKDIR /app

# Copy built artifacts
COPY --from=builder /app/kira-bench /app/kira-bench
COPY --from=builder /app/web/dist /app/web/dist

# Create data directory
RUN mkdir -p /app/data

# Expose port
EXPOSE 3000

# Set data directory as volume
VOLUME ["/app/data"]

# Run the application
CMD ["/app/kira-bench"]
