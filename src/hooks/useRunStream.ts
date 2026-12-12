'use client';

import { useEffect, useState } from 'react';
import type { RunEvent } from '@/lib/types';

type Status = 'idle' | 'running' | 'done' | 'error';
type State = { id: string; events: RunEvent[]; status: Status };

export function useRunStream(runId: string | null): { events: RunEvent[]; status: Status } {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (!runId) return;
    const source = new EventSource(`/api/runs/${runId}/events`);
    const update = (fn: (s: State) => State) =>
      setState((s) => fn(s?.id === runId ? s : { id: runId, events: [], status: 'running' }));
    source.onmessage = (m) => {
      const event: RunEvent = JSON.parse(m.data);
      // Place by SSE id so a replay (strict mode remount) never duplicates events.
      const index = Number(m.lastEventId);
      update((s) => {
        const events = s.events.slice();
        events[Number.isInteger(index) ? index : events.length] = event;
        const status = event.type === 'error' ? 'error' : event.type === 'done' && s.status !== 'error' ? 'done' : s.status;
        return { ...s, events, status };
      });
      if (event.type === 'done') source.close();
    };
    // Reconnection is Task 9: for now a dropped stream before `done` is an error.
    source.onerror = () => {
      source.close();
      update((s) => (s.status === 'done' ? s : { ...s, status: 'error' }));
    };
    return () => source.close();
  }, [runId]);

  if (!runId) return { events: [], status: 'idle' };
  if (state?.id !== runId) return { events: [], status: 'running' };
  return { events: state.events, status: state.status };
}
