'use client';

import { useEffect, useState } from 'react';
import { applyFrame, compact, nextIndex } from '@/lib/stream-state';
import type { RunEvent } from '@/lib/types';

type Status = 'idle' | 'running' | 'done' | 'error';
type State = { id: string; events: RunEvent[]; status: Status };

const MAX_RETRIES = 5;
const RETRY_MS = 1000;

export function useRunStream(runId: string | null): { events: RunEvent[]; status: Status } {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (!runId) return;
    let slots: (RunEvent | undefined)[] = [];
    let status: Status = 'running';
    let finished = false;
    let retries = 0;
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const publish = () => setState({ id: runId, events: compact(slots), status });

    const open = () => {
      // Resume after the last contiguous event; a replayed duplicate is absorbed by id.
      source = new EventSource(`/api/runs/${runId}/events?from=${nextIndex(slots)}`);
      source.onmessage = (m) => {
        retries = 0;
        slots = applyFrame(slots, m.lastEventId, m.data);
        const event = slots[Number(m.lastEventId)];
        if (event?.type === 'error') status = 'error';
        else if (event?.type === 'done') {
          finished = true;
          if (status !== 'error') status = 'done';
          source?.close();
        }
        publish();
      };
      source.onerror = () => {
        source?.close();
        if (finished) return;
        if (retries >= MAX_RETRIES) {
          status = 'error';
          publish();
          return;
        }
        retries++;
        timer = setTimeout(open, RETRY_MS);
      };
    };

    open();
    return () => {
      source?.close();
      clearTimeout(timer);
    };
  }, [runId]);

  if (!runId) return { events: [], status: 'idle' };
  if (state?.id !== runId) return { events: [], status: 'running' };
  return { events: state.events, status: state.status };
}
