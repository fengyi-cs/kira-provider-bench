import { useState, useEffect, useCallback, useRef } from 'preact/hooks';
import { createTestRun, subscribeTestRunProgress } from '../api/test-runs';
import type { CreateTestRunInput } from '../types';

export type TestRunStatus = 'idle' | 'running' | 'done' | 'error';

export interface ChannelProgress {
  phase: 'precheck' | 'formal';
  current: number;
  total: number;
  status: string;
}

export function useTestRun() {
  const [status, setStatus] = useState<TestRunStatus>('idle');
  const [runId, setRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [globalProgress, setGlobalProgress] = useState<{ phase: 'precheck' | 'formal'; current: number; total: number }>({
    phase: 'precheck',
    current: 0,
    total: 0,
  });
  const [channelProgress, setChannelProgress] = useState<Record<string, ChannelProgress>>({});
  
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const MAX_RECONNECT_ATTEMPTS = 3;
  const reconnectTimerRef = useRef<number | null>(null);

  const cleanup = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const connectEventSource = useCallback((id: string) => {
    cleanup();
    
    const es = subscribeTestRunProgress(
      id,
      (event) => {
        reconnectAttemptsRef.current = 0; // Reset on successful message
        
        if (event.type === 'progress') {
          if (event.channel_name) {
            setChannelProgress((prev: Record<string, ChannelProgress>) => ({
              ...prev,
              [event.channel_name!]: {
                phase: event.phase || 'precheck',
                current: event.current || 0,
                total: event.total || 0,
                status: event.status || 'running'
              }
            }));
          } else {
            setGlobalProgress({
              phase: event.phase || 'precheck',
              current: event.current || 0,
              total: event.total || 0,
            });
          }
        } else if (event.type === 'done') {
          setStatus('done');
          cleanup();
        } else if (event.type === 'error') {
          setStatus('error');
          setError((event as { message?: string }).message || 'Unknown error');
          cleanup();
        }
      },
      (_err) => {
        cleanup();
        
        if (status === 'done' || status === 'error') return;
        
        if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttemptsRef.current++;
          const delay = Math.pow(2, reconnectAttemptsRef.current - 1) * 1000;
          
          reconnectTimerRef.current = window.setTimeout(() => {
            connectEventSource(id);
          }, delay);
        } else {
          setStatus('error');
          setError('Connection failed after maximum retries');
        }
      }
    );
    
    eventSourceRef.current = es;
  }, [cleanup, status]);

  const startTest = useCallback(async (input: CreateTestRunInput) => {
    try {
      setStatus('running');
      setError(null);
      setChannelProgress({});
      setGlobalProgress({ phase: 'precheck', current: 0, total: 0 });
      reconnectAttemptsRef.current = 0;
      
      const res = await createTestRun(input);
      setRunId(res.test_run_id);
      
      connectEventSource(res.test_run_id);
      
      return res.test_run_id;
    } catch (_err: unknown) {
      setStatus('error');
      setError(_err instanceof Error ? _err.message : 'Failed to start test');
      throw _err;
    }
  }, [connectEventSource]);

  return {
    status,
    runId,
    error,
    globalProgress,
    channelProgress,
    startTest,
    reset: () => {
      cleanup();
      setStatus('idle');
      setRunId(null);
      setError(null);
      setChannelProgress({});
      setGlobalProgress({ phase: 'precheck', current: 0, total: 0 });
    }
  };
}
