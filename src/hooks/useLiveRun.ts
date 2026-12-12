'use client';

import { useEffect, useRef, useState } from 'react';
import { useRunStream } from '@/hooks/useRunStream';
import { effectiveRun, NOT_FOUND, planStart, postRun } from '@/lib/live-start';
import { PERSONA_LABELS } from '@/lib/personas';
import { getRealStore } from '@/lib/real-stores';
import { getStore } from '@/lib/stores';
import type { PersonaId, RunEvent, AnyStoreId } from '@/lib/types';

type Input = { storeId: AnyStoreId; personaId: PersonaId; runId?: string; attempt: number; takeWebhook: () => string | undefined };
type Result = { events: RunEvent[]; status: 'idle' | 'running' | 'done' | 'error'; runId: string | null; problem: string | null; storeId: AnyStoreId; personaId: PersonaId };

/**
 * One live test: starts a run on mount, or reconnects when `runId` is given on the first attempt.
 * Never aborts the run on unmount. The ref guard keeps Strict Mode from starting two runs;
 * `alive` keeps a late response of an unmounted run from touching the URL or the state.
 */
export function useLiveRun({ storeId, personaId, runId: runParam, attempt, takeWebhook }: Input): Result {
  const plan = planStart({ runParam, attempt });
  const [runId, setRunId] = useState<string | null>(plan === 'reconnect' ? runParam! : null);
  const [problem, setProblem] = useState<string | null>(null);
  const [actual, setActual] = useState<{ storeId: AnyStoreId; personaId: PersonaId } | null>(null);
  const started = useRef(false);
  const alive = useRef(false);
  const stream = useRunStream(runId);

  useEffect(() => {
    alive.current = true;
    if (!started.current) {
      started.current = true;
      const run = effectiveRun(runParam, window.location.search);
      if (planStart({ runParam: run, attempt }) === 'reconnect') {
        fetch(`/api/runs/${encodeURIComponent(run!)}`)
          .then(async (res) => {
            if (!alive.current) return;
            if (res.status === 404) {
              setRunId(null);
              setProblem(NOT_FOUND);
              return;
            }
            if (plan === 'post') setRunId(run!); // run came from the URL, not the props
            if (!res.ok) return;
            // The run is the source of truth when the URL was edited by hand.
            const snap: { persona?: unknown; storeId?: unknown } = await res.json();
            if (alive.current && typeof snap.persona === 'string' && Object.hasOwn(PERSONA_LABELS, snap.persona) && typeof snap.storeId === 'string' && (getRealStore(snap.storeId) || getStore(snap.storeId)))
              setActual({ personaId: snap.persona as PersonaId, storeId: snap.storeId as AnyStoreId });
          })
          .catch(() => {});
      } else {
        const webhookUrl = takeWebhook();
        postRun(fetch, { persona: personaId, storeId, ...(webhookUrl && { webhookUrl }) }).then((r) => {
          if (!alive.current) return;
          if ('problem' in r) return setProblem(r.problem);
          history.replaceState(null, '', `?loja=${storeId}&persona=${personaId}&run=${encodeURIComponent(r.id)}`);
          setRunId(r.id);
        });
      }
    }
    return () => {
      alive.current = false;
    };
  }, [plan, attempt, runParam, personaId, storeId, takeWebhook]);

  // Start failed or run not found: nothing is streaming, so the stream status would stay "idle".
  const status = problem ? 'error' : stream.status;
  return { ...stream, status, runId, problem, storeId: actual?.storeId ?? storeId, personaId: actual?.personaId ?? personaId };
}
