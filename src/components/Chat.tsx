'use client';

import { useEffect, useRef, useState } from 'react';
import { PersonaPicker, StorePicker } from '@/components/PersonaPicker';
import RulesPanel from '@/components/RulesPanel';
import VerdictPanel from '@/components/VerdictPanel';
import { useRunStream } from '@/hooks/useRunStream';
import { PERSONA_LABELS } from '@/lib/personas';
import { parseReplay, playReplay } from '@/lib/replay';
import { STORES } from '@/lib/stores';
import type { PersonaId, RunEvent, StoreId } from '@/lib/types';
import recorded from '../../replays/default.json';

const NOT_FOUND = 'Teste não encontrado. O servidor pode ter sido reiniciado.';
const START_ERRORS: Record<number, string> = {
  400: 'Pedido inválido. Escolha um perfil e tente de novo.',
  429: 'Já há 2 testes em andamento. Aguarde um terminar.',
  500: 'Erro no servidor. Tente novamente mais tarde.',
};

export default function Chat() {
  const [persona, setPersona] = useState<PersonaId | null>(null);
  const [storeId, setStoreId] = useState<StoreId>('moda');
  const [runId, setRunId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [starting, setStarting] = useState(false);
  const { events: liveEvents, status } = useRunStream(runId);
  const [replayEvents, setReplayEvents] = useState<RunEvent[] | null>(null); // null = no replay shown
  const [replaying, setReplaying] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [replayDone, setReplayDone] = useState(false);
  const [selectedTurn, setSelectedTurn] = useState<number | null>(null);
  const events = replayEvents ?? liveEvents;

  useEffect(() => () => abortRef.current?.abort(), []);

  // Reload: reopen the run from ?run=<id> and learn its persona/store from the snapshot.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('run');
    if (!id) return;
    queueMicrotask(() => setRunId(id)); // lint: no sync setState in effects
    fetch(`/api/runs/${encodeURIComponent(id)}`)
      .then(async (res) => {
        if (res.status === 404) {
          history.replaceState(null, '', window.location.pathname);
          setRunId(null);
          setStartError(NOT_FOUND);
          return;
        }
        if (!res.ok) return;
        const snap: { persona?: unknown; storeId?: unknown } = await res.json();
        if (typeof snap.persona === 'string' && snap.persona in PERSONA_LABELS) setPersona(snap.persona as PersonaId);
        if (typeof snap.storeId === 'string' && snap.storeId in STORES) setStoreId(snap.storeId as StoreId);
      })
      .catch(() => {});
  }, []);

  const store = STORES[storeId];
  const verdict = events.find((e) => e.type === 'verdict');
  // A replay has no stream status: unfinished replay without verdict counts as stopped.
  const phaseStatus = replayEvents ? (replaying ? 'idle' : 'done') : status;
  const busy = starting || status === 'running' || replaying;
  const statusText =
    replayEvents ? (replayDone ? 'Replay concluído' : 'Replay (execução gravada)')
    : status === 'idle' ? 'Aguardando'
    : status === 'running' ? 'Em andamento'
    : status === 'error' ? 'Erro'
    : verdict?.verdict === 'Incompleto' ? 'Incompleto'
    : 'Concluído';

  async function start() {
    if (!persona) return;
    setReplayEvents(null);
    setSelectedTurn(null);
    setStarting(true);
    setStartError(null);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona, storeId, ...(webhookUrl.trim() && { webhookUrl: webhookUrl.trim() }) }),
      });
      if (res.status === 201) {
        const body: { id?: unknown } = await res.json();
        if (typeof body.id !== 'string') throw new Error('bad response');
        history.replaceState(null, '', `?run=${encodeURIComponent(body.id)}`);
        setRunId(body.id);
      } else {
        const body: { error?: unknown } = await res.json().catch(() => ({}));
        const detail = res.status === 400 && typeof body.error === 'string' && /webhook/i.test(body.error) ? body.error : undefined;
        setStartError(detail ?? START_ERRORS[res.status] ?? 'Não foi possível iniciar o teste.');
      }
    } catch {
      setStartError('Não foi possível iniciar o teste.');
    } finally {
      setStarting(false);
    }
  }

  async function toggleReplay() {
    if (replaying) {
      abortRef.current?.abort();
      return;
    }
    let file;
    try {
      file = parseReplay(recorded);
    } catch {
      setStartError('Não foi possível abrir o replay.');
      return;
    }
    const ctl = new AbortController();
    abortRef.current = ctl;
    setReplayDone(false);
    setPersona(file.persona);
    setStoreId(file.storeId);
    setStartError(null);
    setReplayEvents([]);
    setSelectedTurn(null);
    setReplaying(true);
    await playReplay(file.events, (e) => setReplayEvents((prev) => [...(prev ?? []), e]), { signal: ctl.signal });
    setReplaying(false);
    setReplayDone(true);
  }

  function selectTurn(turn: number) {
    setSelectedTurn(turn);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(`turn-${turn}`)?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }

  return (
    <div className="layout">
      <div className="stack">
        <section className="card controls" aria-label="Configuração do teste">
          <StorePicker value={storeId} disabled={busy} onChange={setStoreId} />
          <RulesPanel store={store} />
          <PersonaPicker value={persona} disabled={replaying} onChange={setPersona} />
          <details className="panel">
            <summary>Avançado</summary>
            <label className="field-label">
              URL do webhook do seu agente (opcional)
              <input type="url" value={webhookUrl} disabled={busy} onChange={(e) => setWebhookUrl(e.target.value)} />
            </label>
            <p className="muted">Recebe POST {'{messages}'} e responde {'{reply}'}. Sem URL, o teste usa o bot demo.</p>
          </details>
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={busy || !persona} onClick={start}>Iniciar Teste</button>
            <button type="button" className="btn btn-secondary" disabled={!replaying && (starting || status === 'running')} onClick={toggleReplay}>
              {replaying ? 'Parar replay' : 'Replay'}
            </button>
            {status === 'done' && runId && !replayEvents && (
              <a className="link" href={`/api/runs/${encodeURIComponent(runId)}/export`} download>Baixar replay (JSON)</a>
            )}
          </div>
          {startError && <p className="alert" role="alert">{startError}</p>}
          <p className="muted">Status: {statusText}</p>
        </section>

        <section className="card" aria-labelledby="chat-title">
          <h2 id="chat-title">Conversa</h2>
          <div className="chat-log" role="log" aria-live="polite" aria-label="Mensagens do teste">
            {events.length === 0 && <p className="chat-empty">As mensagens aparecem aqui quando o teste começar.</p>}
            {events.map((e, i) => {
              if (e.type === 'notice') return <p key={i} className="notice">{e.text}</p>;
              if (e.type === 'error') return <p key={i} className="alert" role="alert">Erro: {e.message}</p>;
              if (e.type !== 'message') return null;
              const customer = e.turn.role === 'customer';
              return (
                <div
                  key={i}
                  id={`turn-${e.turn.index}`}
                  data-turn={e.turn.index}
                  aria-current={selectedTurn === e.turn.index ? 'true' : undefined}
                  className={`msg ${customer ? 'customer' : 'bot'}${selectedTurn === e.turn.index ? ' is-highlighted' : ''}`}
                >
                  <div className="msg-turn">Turno {e.turn.index + 1}</div>
                  <div className="msg-who">{customer ? 'Cliente' : 'Bot'}</div>
                  <div className="msg-body">{e.turn.content}</div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="verdict-col">
        <VerdictPanel events={events} status={phaseStatus} selectedTurn={selectedTurn} onSelectTurn={selectTurn} />
      </div>
    </div>
  );
}
