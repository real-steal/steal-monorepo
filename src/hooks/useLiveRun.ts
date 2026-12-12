'use client';

import { useEffect, useRef, useState } from 'react';
import { useRunStream } from '@/hooks/useRunStream';
import { PERSONA_LABELS } from '@/lib/personas';
import { getStore } from '@/lib/stores';
import type { PersonaId, RunEvent, StoreId } from '@/lib/types';

export const NOT_FOUND = 'Teste não encontrado. O servidor pode ter sido reiniciado.';
const START_ERRORS: Record<number, string> = {
  400: 'Pedido inválido. Escolha outra loja ou persona e tente de novo.',
  429: 'Já há 2 testes em andamento. Aguarde um terminar.',
  500: 'Erro no servidor. Tente novamente mais tarde.',
};

type Input = { storeId: StoreId; personaId: PersonaId; runId?: string; takeWebhook: () => string | undefined };
type Result = { events: RunEvent[]; status: 'idle' | 'running' | 'done' | 'error'; runId: string | null; problem: string | null; storeId: StoreId; personaId: PersonaId };

/**
 * One live test: starts a run on mount, or reconnects when `runId` is given.
 * Never aborts the run on unmount. The ref guard keeps Strict Mode from starting two runs.
 */
export function useLiveRun({ storeId, personaId, runId: initialRunId, takeWebhook }: Input): Result {
  const [runId, setRunId] = useState<string | null>(initialRunId ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const [actual, setActual] = useState<{ storeId: StoreId; personaId: PersonaId } | null>(null);
  const started = useRef(false);
  const stream = useRunStream(runId);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (initialRunId) {
      fetch(`/api/runs/${encodeURIComponent(initialRunId)}`)
        .then(async (res) => {
          if (res.status === 404) {
            setRunId(null);
            setProblem(NOT_FOUND);
            return;
          }
          if (!res.ok) return;
          // The run is the source of truth when the URL was edited by hand.
          const snap: { persona?: unknown; storeId?: unknown } = await res.json();
          if (typeof snap.persona === 'string' && Object.hasOwn(PERSONA_LABELS, snap.persona) && typeof snap.storeId === 'string' && getStore(snap.storeId))
            setActual({ personaId: snap.persona as PersonaId, storeId: snap.storeId as StoreId });
        })
        .catch(() => {});
      return;
    }
    const webhookUrl = takeWebhook();
    fetch('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ persona: personaId, storeId, ...(webhookUrl && { webhookUrl }) }),
    })
      .then(async (res) => {
        if (res.status === 201) {
          const body: { id?: unknown } = await res.json();
          if (typeof body.id !== 'string') throw new Error('bad response');
          history.replaceState(null, '', `?loja=${storeId}&persona=${personaId}&run=${encodeURIComponent(body.id)}`);
          setRunId(body.id);
          return;
        }
        const body: { error?: unknown } = await res.json().catch(() => ({}));
        const detail = res.status === 400 && typeof body.error === 'string' && /webhook/i.test(body.error) ? body.error : undefined;
        setProblem(detail ?? START_ERRORS[res.status] ?? 'Não foi possível iniciar o teste.');
      })
      .catch(() => setProblem('Não foi possível iniciar o teste.'));
  }, [initialRunId, personaId, storeId, takeWebhook]);

  // Start failed or run not found: nothing is streaming, so the stream status would stay "idle".
  const status = problem ? 'error' : stream.status;
  return { ...stream, status, runId, problem, storeId: actual?.storeId ?? storeId, personaId: actual?.personaId ?? personaId };
}
