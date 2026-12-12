'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import RunView from '@/components/RunView';
import { parseReplay, playReplay, type ReplayFile } from '@/lib/replay';
import type { RunEvent } from '@/lib/types';
import recorded from '../../replays/default.json';

// Parsed when used, not at import: a broken bundled file must not crash the module. Plays with no network access.
function load(): ReplayFile | null {
  try {
    return parseReplay(recorded);
  } catch {
    return null;
  }
}

export default function ReplayRun() {
  const [attempt, setAttempt] = useState(0);
  const [file] = useState(load);
  if (!file) return <p className="alert" role="alert">Não foi possível abrir o replay.</p>;
  return <Play key={attempt} file={file} onAgain={() => setAttempt((n) => n + 1)} />;
}

function Play({ file, onAgain }: { file: ReplayFile; onAgain: () => void }) {
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [finished, setFinished] = useState(false);
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => {
    // Own the buffer per effect run: Strict Mode re-runs this, and the second run overwrites the first one's state.
    const acc: RunEvent[] = [];
    const c = new AbortController();
    ctl.current = c;
    let mounted = true;
    playReplay(file.events, (e) => { acc.push(e); setEvents([...acc]); }, { signal: c.signal }).then(() => mounted && setFinished(true));
    return () => {
      mounted = false;
      c.abort();
    };
  }, [file]);

  const again = <button type="button" className="pill pill--sm pill--ghost" onClick={onAgain}>Repetir replay</button>;
  return (
    <RunView
      recorded
      storeId={file.storeId}
      personaId={file.persona}
      events={events}
      status={finished ? 'done' : 'running'}
      statusLabel={finished ? 'Replay concluído' : 'Replay (execução gravada)'}
      restart={again}
      actions={
        <>
          {finished ? again : <button type="button" className="pill pill--sm pill--ghost" onClick={() => ctl.current?.abort()}>Parar replay</button>}
          <Link href="/#personas" className="pill pill--sm">Novo teste</Link>
        </>
      }
    />
  );
}
