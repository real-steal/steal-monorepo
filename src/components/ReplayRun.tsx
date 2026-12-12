'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import RunView from '@/components/RunView';
import { parseReplay, playReplay } from '@/lib/replay';
import type { RunEvent } from '@/lib/types';
import recorded from '../../replays/default.json';

// Parsed once at module load: the bundled file is static. Plays with no network access.
const FILE = parseReplay(recorded);

export default function ReplayRun() {
  const [attempt, setAttempt] = useState(0);
  return <Play key={attempt} onAgain={() => setAttempt((n) => n + 1)} />;
}

function Play({ onAgain }: { onAgain: () => void }) {
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [finished, setFinished] = useState(false);
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => {
    // Own the buffer per effect run: Strict Mode re-runs this, and the second run overwrites the first one's state.
    const acc: RunEvent[] = [];
    const c = new AbortController();
    ctl.current = c;
    let mounted = true;
    playReplay(FILE.events, (e) => { acc.push(e); setEvents([...acc]); }, { signal: c.signal }).then(() => mounted && setFinished(true));
    return () => {
      mounted = false;
      c.abort();
    };
  }, []);

  return (
    <RunView
      recorded
      storeId={FILE.storeId}
      personaId={FILE.persona}
      events={events}
      status={finished ? 'done' : 'running'}
      restart={<button type="button" className="pill pill--sm pill--ghost" onClick={onAgain}>Repetir replay</button>}
      statusLabel={finished ? 'Replay concluído' : 'Replay (execução gravada)'}
      actions={
        <>
          {finished ? (
            <button type="button" className="pill pill--sm pill--ghost" onClick={onAgain}>Repetir replay</button>
          ) : (
            <button type="button" className="pill pill--sm pill--ghost" onClick={() => ctl.current?.abort()}>Parar replay</button>
          )}
          <Link href="/#personas" className="pill pill--sm">Novo teste</Link>
        </>
      }
    />
  );
}
