'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Analysis from '@/components/Analysis';
import { ChatLog } from '@/components/ChatLog';
import Report from '@/components/Report';
import { ReadRulesBox, RuleBox } from '@/components/StoreRules';
import { freshRunState } from '@/lib/run-state';
import { scrollBehavior } from '@/lib/motion';
import { PERSONA_LABELS } from '@/lib/personas';
import { storeName } from '@/lib/store-ui';
import { getStore } from '@/lib/stores';
import type { PersonaId, RunEvent, AnyStoreId } from '@/lib/types';
import { runStatus, type RunStatus } from '@/lib/verdict-view';

const STATUS_LABEL: Record<RunStatus, string> = { running: 'Em andamento', judging: 'Juiz analisando', done: 'Concluído', error: 'Erro' };

type Props = {
  storeId: AnyStoreId;
  personaId: PersonaId;
  events: RunEvent[];
  status: 'idle' | 'running' | 'done' | 'error';
  /** Start failed or run not found: shown instead of the report. */
  problem?: string | null;
  actions: ReactNode;
  restart?: ReactNode;
};

/** Chat + report for one run, fed by the live stream. */
export default function RunView({ storeId, personaId, events, status, problem, actions, restart }: Props) {
  const [target, setTarget] = useState(() => freshRunState().target);
  const chatRef = useRef<HTMLDivElement>(null);
  const analysisRef = useRef<HTMLDetailsElement>(null);
  const [analysisOpen, setAnalysisOpen] = useState(() => freshRunState().analysisOpen);
  const store = getStore(storeId); // demo stores only; real stores have no static rules
  const persona = PERSONA_LABELS[personaId];
  const ui = runStatus(events, status);

  const turns = events.flatMap((e) => (e.type === 'message' ? [e.turn] : []));
  const readRules = events.find((e) => e.type === 'rules')?.rules;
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
          <p className="eyebrow">Teste · {storeName(storeId)} vs {persona}</p>
          <h1>{persona}</h1>
        </div>
        <div className="actions">
          <span className="status" data-state={ui === 'judging' ? 'running' : ui} role="status">
            <i aria-hidden />
            {STATUS_LABEL[ui]}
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
              <ChatLog events={events} persona={persona} violations={violations} target={target} />
              {ui === 'running' && turns.length > 0 && (
                <p className={`typing${nextIsBot ? '' : ' is-customer'}`} aria-hidden>
                  <i />
                  <i />
                  <i />
                </p>
              )}
            </div>
          </section>
          {store && <RuleBox store={store} />}
          {readRules && <ReadRulesBox name={storeName(storeId)} rules={readRules} />}
        </div>

        <aside className="run__side" aria-label="Laudo">
          {problem && events.length === 0 ? (
            <div className="card">
              <p className="eyebrow">Sem laudo</p>
              <h2>Não foi possível abrir o teste.</h2>
              <p className="small" role="alert">{problem}</p>
              <div className="actions">{restart}<Link href="/#personas" className="textlink">Montar outro teste</Link></div>
            </div>
          ) : (
            <Report events={events} status={status} selectedTurn={target} onSelectTurn={goToTurn} onOpenAnalysis={verdict ? openAnalysis : undefined} analysisOpen={analysisOpen} restart={restart} />
          )}
        </aside>
      </div>
      {verdict && <Analysis ref={analysisRef} onToggle={setAnalysisOpen} turns={turns} violations={violations} />}
    </>
  );
}
