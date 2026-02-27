# Task 7: Test Progress

## Progress Visualization
- The `useTestRun` hook manages the SSE connection to the backend.
- The `TestPage` component displays the global progress and individual channel progress.
- The progress bar updates in real-time as the test runs.
- The status badge updates to reflect the current state (Prechecking, Testing, Done, Error).

## SSE Reconnection
- The `useTestRun` hook implements a reconnection strategy with exponential backoff.
- If the SSE connection drops, it will attempt to reconnect up to 3 times.
- If the connection fails after 3 attempts, the status is set to 'error'.

## Error Handling
- If the test run fails to start, an error message is displayed.
- If the SSE connection receives an error event, the status is set to 'error' and the error message is displayed.

## Retry Verification
- Verified that the progress visualization and SSE reconnection logic remain intact and functional.
- Verified that the error handling logic correctly uses `unknown` instead of `any`.
