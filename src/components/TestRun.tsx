'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import RunView from '@/components/RunView';
import { useLiveRun } from '@/hooks/useLiveRun';
import { browserStorage, listCases, saveCase, shouldSave, wasDeleted } from '@/lib/case-history';
import { freshRunState } from '@/lib/run-state';
import type { PersonaId, AnyStoreId } from '@/lib/types';
import { takeWebhook } from '@/lib/webhook-stash';

type Props = { storeId: AnyStoreId; personaId: PersonaId; runId?: string };

export default function TestRun({ storeId, personaId, runId }: Props) {
  const [attempt, setAttempt] = useState(0);
  // The webhook is read once and kept, so "Rodar de novo" reuses it; a reconnect never reads it until a new run starts.
  const webhook = useRef<{ taken: boolean; url?: string }>({ taken: false });
  const take = useCallback(() => {
    if (!webhook.current.taken) webhook.current = { taken: true, url: takeWebhook() };
    return webhook.current.url;
  }, []);
  // key remounts the run so the stream and the start guard begin clean
  return <Run key={attempt} {...{ storeId, personaId }} {...{ runId, attempt }} take={take} onRestart={() => {
    window.scrollTo({ top: 0, behavior: 'auto' }); // a new run starts at the top, not where the last report left the page
    setAttempt((n) => n + 1);
  }} />;
}

function Run({ storeId, personaId, runId, attempt, take, onRestart }: Props & { attempt: number; take: () => string | undefined; onRestart: () => void }) {
  const run = useLiveRun({ storeId, personaId, runId, attempt, takeWebhook: take });
  const [saved, setSaved] = useState(() => freshRunState().saved);
  const savedId = useRef(freshRunState().savedId);
  // One save per finished run. Re-saving the same id is harmless, but a reconnect to an old run must not bump its date.
  useEffect(() => {
    if (!run.runId || savedId.current === run.runId || !shouldSave(run.events, run.status)) return;
    savedId.current = run.runId;
    const storage = browserStorage();
    // a case the user deleted stays deleted when its ?run= URL is reloaded
    if (!wasDeleted(storage, run.runId) && !listCases(storage).some((c) => c.id === run.runId))
      saveCase(storage, { version: 1, id: run.runId, savedAt: new Date().toISOString(), persona: run.personaId, storeId: run.storeId, events: run.events });
    setSaved(listCases(storage).some((c) => c.id === run.runId));
  }, [run.runId, run.events, run.status, run.personaId, run.storeId]);
  // idle covers the POST in flight: a second start there would orphan the first run
  const busy = run.status !== 'done' && run.status !== 'error';
  const again = (
    <button type="button" className="pill pill--sm pill--ghost" disabled={busy} onClick={onRestart}>
      Rodar de novo
    </button>
  );
  const [stopping, setStopping] = useState(false);
  // The demo orchestrator (moda) does not honour the abort signal, so stopping is offered for real stores only.
  const running = storeId !== 'moda' && run.status === 'running' && !!run.runId && !run.events.some((e) => e.type === 'verdict');
  const stop = (
    <button
      type="button"
      className="pill pill--sm pill--ghost"
      disabled={stopping}
      onClick={() => {
        setStopping(true);
        fetch(`/api/runs/${encodeURIComponent(run.runId!)}/stop`, { method: 'POST' }).catch(() => setStopping(false));
      }}
    >
      {stopping ? 'Avaliando…' : 'Parar e avaliar'}
    </button>
  );
  const retry = (
    <button type="button" className="pill pill--sm pill--ghost" disabled={busy} onClick={onRestart}>
      Tentar de novo
    </button>
  );
  return (
    <RunView
      storeId={run.storeId}
      personaId={run.personaId}
      events={run.events}
      status={run.status}
      problem={run.problem}
      restart={retry}
      actions={
        <>
          {running ? stop : again}
          {run.status === 'done' && run.runId && (
            <a className="textlink" href={`/api/runs/${encodeURIComponent(run.runId)}/export`} download>
              Baixar JSON
            </a>
          )}
          {saved && (
            <Link href="/historico" className="textlink">
              Ver no histórico
            </Link>
          )}
          <Link href="/#personas" className="pill pill--sm">
            Novo teste
          </Link>
        </>
      }
    />
  );
}
