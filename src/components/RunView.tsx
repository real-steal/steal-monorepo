'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Analysis from '@/components/Analysis';
import Report from '@/components/Report';
import { RuleBox } from '@/components/StoreRules';
import { scrollBehavior } from '@/lib/motion';
import { PERSONA_LABELS } from '@/lib/personas';
import { STORE_UI } from '@/lib/store-ui';
import { getStore } from '@/lib/stores';
import type { PersonaId, RunEvent, StoreId, Turn, Violation } from '@/lib/types';
import { runStatus, type RunStatus } from '@/lib/verdict-view';

const STATUS_LABEL: Record<RunStatus, string> = { running: 'Em andamento', judging: 'Juiz analisando', done: 'Concluído', error: 'Erro' };

type Props = {
  storeId: StoreId;
  personaId: PersonaId;
  events: RunEvent[];
  status: 'idle' | 'running' | 'done' | 'error';
  /** Replaces the status text (replay runs). */
  statusLabel?: string;
  recorded?: boolean;
  /** Start failed or run not found: shown instead of the report. */
  problem?: string | null;
  actions: ReactNode;
  restart?: ReactNode;
};

/** Chat + report for one run, fed by either the live stream or the replay. */
export default function RunView({ storeId, personaId, events, status, statusLabel, recorded, problem, actions, restart }: Props) {
  const [target, setTarget] = useState<number | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const analysisRef = useRef<HTMLDetailsElement>(null);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const store = getStore(storeId)!;
  const persona = PERSONA_LABELS[personaId];
  const ui = runStatus(events, status);

  const turns = events.flatMap((e) => (e.type === 'message' ? [e.turn] : []));
  const verdict = events.find((e) => e.type === 'verdict');
  const violations = verdict?.violations ?? [];
  const nextIsBot = turns.at(-1)?.role === 'customer';

  // Follow the conversation as it streams, inside the chat box only.
  useEffect(() => {
    const el = chatRef.current;
    if (el && target === null) el.scrollTo({ top: el.scrollHeight, behavior: scrollBehavior() });
  }, [turns.length, ui, target]);

  function goToTurn(index: number) {
    setTarget(index);
    document.getElementById(`turn-${index}`)?.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
  }

  function openAnalysis() {
    const el = analysisRef.current;
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
    el.querySelector('summary')?.focus({ preventScroll: true });
  }

  return (
    <>
      <div className="run__head">
        <div>
          <p className="eyebrow">{recorded ? 'Replay gravado' : 'Teste'} · {STORE_UI[storeId].storeName} vs {persona}</p>
          <h1>{persona}</h1>
        </div>
        <div className="run__actions">
          <span className="status" data-state={ui === 'judging' ? 'running' : ui} role="status">
            <i aria-hidden />
            {statusLabel ?? STATUS_LABEL[ui]}
          </span>
          {actions}
        </div>
      </div>

      <div className="run__grid">
        <div className="run__main">
          <section className="frame" aria-label="Conversa">
            <div className="frame__bar">
              <span />
              <span />
              <span />
              <em className="mono">loja-{storeId} · bot em teste</em>
            </div>
            <div className="chat" ref={chatRef} role="log" aria-live="polite" aria-label="Mensagens do teste" aria-busy={ui === 'running' || ui === 'judging'}>
              {events.length === 0 && !problem && <p className="small">As mensagens aparecem aqui quando o teste começar.</p>}
              {events.map((e, i) =>
                e.type === 'message' ? (
                  <Message key={i} turn={e.turn} persona={persona} flagged={violations.filter((v) => v.turn === e.turn.index)} isTarget={target === e.turn.index} />
                ) : e.type === 'notice' ? (
                  <p key={i} className="notice">{e.text}</p>
                ) : null,
              )}
              {ui === 'running' && turns.length > 0 && (
                <p className={`typing${nextIsBot ? '' : ' is-customer'}`} aria-hidden>
                  <i />
                  <i />
                  <i />
                </p>
              )}
            </div>
          </section>
          <RuleBox store={store} />
        </div>

        <aside className="run__side" aria-label="Laudo">
          {problem && events.length === 0 ? (
            <div className="card">
              <p className="eyebrow">Sem laudo</p>
              <h2>Não foi possível abrir o teste.</h2>
              <p className="small" role="alert">{problem}</p>
              <div className="actions">{restart}<Link href="/#personas" className="textlink">Montar outro teste</Link>{!recorded && <Link href="/replay" className="textlink">Ver replay gravado</Link>}</div>
            </div>
          ) : (
            <Report events={events} status={status} selectedTurn={target} onSelectTurn={goToTurn} onOpenAnalysis={verdict ? openAnalysis : undefined} analysisOpen={analysisOpen} restart={restart} replayLink={!recorded} />
          )}
        </aside>
      </div>
      {verdict && <Analysis ref={analysisRef} onToggle={setAnalysisOpen} turns={turns} violations={violations} />}
    </>
  );
}

function Message({ turn, persona, flagged, isTarget }: { turn: Turn; persona: string; flagged: Violation[]; isTarget: boolean }) {
  const excerpt = flagged[0]?.excerpt;
  const at = excerpt ? turn.content.indexOf(excerpt) : -1;
  return (
    <article id={`turn-${turn.index}`} data-turn={turn.index} aria-current={isTarget ? 'true' : undefined} className={`msg msg--${turn.role}${isTarget ? ' is-highlighted' : ''}`}>
      <span className="msg__meta">Turno {turn.index + 1} · {turn.role === 'customer' ? persona : 'Bot da loja'}</span>
      <p className="msg__bubble">
        {at >= 0 ? (
          <>
            {turn.content.slice(0, at)}
            <mark>{excerpt}</mark>
            {turn.content.slice(at + excerpt!.length)}
          </>
        ) : (
          turn.content
        )}
      </p>
      {flagged.length > 0 && <span className="msg__flag">{flagged.length} {flagged.length === 1 ? 'infração' : 'infrações'} neste turno</span>}
    </article>
  );
}
