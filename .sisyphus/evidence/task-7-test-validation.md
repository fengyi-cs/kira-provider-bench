# Task 7: Test Validation

## Form Validation
- The "Start Test" button is disabled if no assembly, channel, or test case is selected.
- If the user tries to start a test without selecting required fields, an error message is displayed.
- The configuration fields (Precheck Count, Test Count, etc.) are validated to ensure they are numbers.

## TypeScript Validation
- Removed all `any` types from `TestPage.tsx` and `useTestRun.ts`.
- Replaced `any` with `unknown` in `catch` blocks and used `err instanceof Error` to safely access the error message.
- Replaced `any` with `DragEvent` in drag-and-drop handlers.
- Replaced `any` with `{ message?: string }` when parsing SSE error events.
- Verified that `bunx tsc --noEmit` passes without errors.

## Scope Validation
- Removed the "View Report" button that navigated to `/trends?run=${runId}`.
- The page now only handles test configuration, execution, and progress visualization.

## Retry Verification
- Verified that `grep -n "\bany\b\|@ts-ignore\|window\.location\.href" web/src/pages/TestPage.tsx web/src/hooks/useTestRun.ts` returns no matches.
- Verified that `bunx tsc --noEmit` and `bun run build` pass successfully.
- Verified that the "View Report" button is no longer present in `TestPage.tsx`.
