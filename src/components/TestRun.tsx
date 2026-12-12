'use client';

import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';
import RunView from '@/components/RunView';
import { useLiveRun } from '@/hooks/useLiveRun';
import type { PersonaId, StoreId } from '@/lib/types';
import { takeWebhook } from '@/lib/webhook-stash';

type Props = { storeId: StoreId; personaId: PersonaId; runId?: string };

export default function TestRun({ storeId, personaId, runId }: Props) {
  const [attempt, setAttempt] = useState(0);
  // The webhook is read once and kept, so "Rodar de novo" reuses it; a reconnect never reads it until a new run starts.
  const webhook = useRef<{ taken: boolean; url?: string }>({ taken: false });
  const take = useCallback(() => {
    if (!webhook.current.taken) webhook.current = { taken: true, url: takeWebhook() };
    return webhook.current.url;
  }, []);
  // key remounts the run so the stream and the start guard begin clean
  return <Run key={attempt} {...{ storeId, personaId }} {...{ runId, attempt }} take={take} onRestart={() => setAttempt((n) => n + 1)} />;
}

function Run({ storeId, personaId, runId, attempt, take, onRestart }: Props & { attempt: number; take: () => string | undefined; onRestart: () => void }) {
  const run = useLiveRun({ storeId, personaId, runId, attempt, takeWebhook: take });
  // idle covers the POST in flight: a second start there would orphan the first run
  const busy = run.status !== 'done' && run.status !== 'error';
  const again = (
    <button type="button" className="pill pill--sm pill--ghost" disabled={busy} onClick={onRestart}>
      Rodar de novo
    </button>
  );
  return (
    <RunView
      storeId={run.storeId}
      personaId={run.personaId}
      events={run.events}
      status={run.status}
      problem={run.problem}
      restart={again}
      actions={
        <>
          {again}
          {run.status === 'done' && run.runId && (
            <a className="textlink" href={`/api/runs/${encodeURIComponent(run.runId)}/export`} download>
              Baixar replay (JSON)
            </a>
          )}
          <Link href="/#personas" className="pill pill--sm">
            Novo teste
          </Link>
        </>
      }
    />
  );
}
