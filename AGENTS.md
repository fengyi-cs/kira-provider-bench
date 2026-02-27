# AGENTS.md — kira-provider-bench

LLM provider benchmarking tool. Bun + TypeScript, SQLite persistence, OpenAI-compatible API testing with SSE streaming, refusal/truncation detection, and AI-enhanced reporting.

## Build / Test / Run

```bash
# Install dependencies
bun install

# Run dev server (port 3000)
bun run src/index.ts

# Run ALL tests
bun test --run

# Run a single test file
bun test --run src/engine/metrics.test.ts

# Run tests matching a pattern
bun test --run -t "calculateMetrics"

# Compile to standalone binary
bun build --compile src/index.ts --outfile kira-bench

# Type-check (no emit)
bunx tsc --noEmit
```

No linter or formatter is configured. Keep code consistent with existing style manually.

## Project Structure

```
src/
├── index.ts              # Entry: Bun.serve on config.port
├── config.ts             # App config (port, host, dataDir)
├── router.ts             # HTTP router, REST API, SSE streaming
├── cases.ts              # Test case CRUD, JSONL import
├── channels.ts           # Channel (provider endpoint) CRUD
├── assemblies.ts         # Assembly management
├── test-config.ts        # TestConfig interface + validation
├── report.ts             # Report generation
├── trends.ts             # Trend analysis
├── ai/
│   ├── config.ts         # AI enhancer config from env vars
│   └── enhancer.ts       # Slot filling, rewriting, report enhancement
├── db/
│   ├── index.ts          # SQLite schema, WAL mode, FK on
│   └── queries.ts        # DB query helpers
├── engine/
│   ├── orchestrator.ts   # Test execution: concurrency, retries, phases
│   ├── requester.ts      # HTTP client: OpenAI + Google AI, SSE parsing
│   ├── metrics.ts        # Aggregated + per-case metrics calculation
│   ├── refusal.ts        # Refusal detection (explicit/empty/failure)
│   ├── truncation.ts     # Truncation detection (finish_reason/timeout)
│   └── message-builder.ts
└── ui/
    └── inline.ts         # Inline UI rendering
```

## TypeScript Configuration

- **Target**: ESNext, module: Preserve, strict: true
- **Path alias**: `@/*` → `src/*`
- **verbatimModuleSyntax**: true — use `import type` for type-only imports
- **noUncheckedIndexedAccess**: true — indexed access returns `T | undefined`
- **noImplicitOverride**: true — use `override` keyword explicitly
- **noFallthroughCasesInSwitch**: true
- **noEmit**: true — Bun handles execution directly, no tsc compilation step

## Code Style

### Imports

- Use `import type { X }` for type-only imports (enforced by verbatimModuleSyntax)
- Node built-ins use `node:` prefix: `import { mkdirSync } from "node:fs"`
- Bun APIs imported directly: `import { Database } from "bun:sqlite"`
- Path alias `@/` for project imports: `import { config } from "@/config"`
- Group: node/bun built-ins → external deps → project imports (no blank line separators observed)

### Formatting

- 2-space indentation
- Single quotes for strings (occasional double quotes acceptable)
- Semicolons required
- Trailing commas in multi-line objects/arrays/params
- No blank line between import groups
- Arrow functions preferred for callbacks and short helpers
- Named `function` declarations for exported/public functions

### Naming

- `camelCase` for variables, functions, parameters
- `PascalCase` for types, interfaces, classes
- `UPPER_SNAKE_CASE` for constants (e.g., `DB_PATH`, `REFUSAL_PHRASES_CN`)
- Interfaces: plain noun names (`Channel`, `MetricInput`, `TestConfig`), no `I` prefix
- Type unions: string literal unions preferred over enums (`'explicit' | 'empty' | 'failure'`)

### Types

- Strict mode — no `any`, no `@ts-ignore`, no `@ts-expect-error`
- Prefer `interface` for object shapes, `type` for unions/intersections
- Use `Partial<T>` for optional overrides in test helpers
- Return types: explicit on exported functions, inferred on internal helpers
- Null handling: return `null` for "not found" cases, throw for validation errors

### Error Handling

- Throw descriptive `Error` with message strings for validation failures
- Router catches errors and maps message content to HTTP status codes
- Functions that can fail gracefully return `null` (e.g., `getAIConfig()`)
- AI enhancement functions degrade silently — never crash the main flow
- Use `try/catch` at API boundaries (router handlers)

### Functions

- Keep functions focused and small
- Use helper functions for repeated logic (e.g., `makeInput` in tests, `round2` in metrics)
- Prefer pure functions where possible — side effects at boundaries only
- Async functions: use `async/await`, not raw Promises

## Testing

- **Framework**: `bun:test` (built-in)
- **Co-location**: Test files live next to source: `metrics.ts` → `metrics.test.ts`
- **Pattern**: `describe` blocks per function, `test`/`it` for cases
- **Helpers**: Use `makeInput`-style factory functions with `Partial<T>` overrides for test data
- **E2E**: `e2e.test.ts` spins up mock provider + app server, tests full API workflow
- **Lifecycle**: `beforeAll`/`afterAll` for server setup, `beforeEach` for DB reset
- **No mocking libraries** — use real Bun servers as mock endpoints

```typescript
// Test helper pattern used throughout:
function makeInput(overrides: Partial<MetricInput> = {}): MetricInput {
  return {
    status: 'success',
    response_text: 'Hello',
    // ... defaults
    ...overrides,
  };
}
```

## Database

- **bun:sqlite** with WAL mode and foreign keys enabled
- Schema defined inline in `src/db/index.ts` via `CREATE TABLE IF NOT EXISTS`
- Data stored at `config.dataDir/bench.db`
- Direct SQL queries — no ORM

## Key Patterns

### SSE Streaming
The requester (`src/engine/requester.ts`) implements a custom SSE parser with three timeout types: `ttfb` (time to first byte), `idle` (between chunks), `total` (overall). Uses `AbortController` for cancellation.

### Refusal Detection
Three-path detection priority: error/failure → empty/whitespace → explicit phrase matching. Chinese and English phrase lists. RP (roleplay) false-positive guard strips quoted content before matching.

### Concurrency Control
`Semaphore` class in orchestrator controls concurrent requests per channel. Configurable via `TestConfig.concurrentRequests`.

### Graceful Degradation
AI features (slot filling, rewriting, report enhancement) return original input when AI config is missing or requests fail. Never block core benchmarking flow.

## Environment Variables

| Variable | Purpose | Default |
|---|---|---|
| `AI_ENHANCER_BASE_URL` | AI enhancer API endpoint | (disabled if unset) |
| `AI_ENHANCER_API_KEY` | AI enhancer API key | (disabled if unset) |
| `AI_ENHANCER_MODEL` | AI model name | `gemini-2.5-flash` |
