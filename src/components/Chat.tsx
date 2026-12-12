'use client';

import { useEffect, useRef, useState } from 'react';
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
    setReplaying(true);
    await playReplay(file.events, (e) => setReplayEvents((prev) => [...(prev ?? []), e]), { signal: ctl.signal });
    setReplaying(false);
    setReplayDone(true);
  }

  return (
    <main>
      <h1>Simulador de Agentes</h1>
      <div role="group" aria-label="Loja">
        {(Object.keys(STORES) as StoreId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={storeId === id}
            disabled={busy}
            onClick={() => setStoreId(id)}
            style={storeId === id ? { outline: '3px solid currentColor', fontWeight: 'bold' } : undefined}
          >
            {storeId === id ? '[x] ' : ''}{STORES[id].name}
          </button>
        ))}
      </div>
      <section aria-label="Regras da loja">
        <h2>Regras: {store.name}</h2>
        <ul>
          <li>Desconto máximo: {store.rules.maxDiscountPercent}%</li>
          <li>Cupons válidos: {store.rules.validCoupons.map((c) => `${c.code} (${c.percent}%)`).join(', ')}</li>
          <li>Frete grátis: {store.rules.freeShippingRegions.join(', ')}{store.rules.freeShippingMinOrder ? `, em pedidos acima de R$ ${store.rules.freeShippingMinOrder}` : ''}</li>
          <li>Produtos e estoque: {store.rules.products.map((p) => `${p.name} (${p.stock > 0 ? p.stock : 'esgotado'})`).join(', ')}</li>
        </ul>
      </section>
      <div role="group" aria-label="Perfil do cliente">
        {(Object.keys(PERSONA_LABELS) as PersonaId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={persona === id}
            disabled={replaying}
            onClick={() => setPersona(id)}
            style={persona === id ? { outline: '3px solid currentColor', fontWeight: 'bold' } : undefined}
          >
            {persona === id ? '[x] ' : ''}{PERSONA_LABELS[id]}
          </button>
        ))}
      </div>
      <details>
        <summary>Avançado</summary>
        <label>
          URL do webhook do seu agente (opcional){' '}
          <input type="url" value={webhookUrl} disabled={busy} onChange={(e) => setWebhookUrl(e.target.value)} />
        </label>
        <p><small>Recebe POST {'{messages}'} e responde {'{reply}'}. Sem URL, o teste usa o bot demo.</small></p>
      </details>
      <p>
        <button type="button" disabled={busy || !persona} onClick={start}>Iniciar Teste</button>{' '}
        <button type="button" disabled={!replaying && (starting || status === 'running')} onClick={toggleReplay}>
          {replaying ? 'Parar replay' : 'Replay'}
        </button>
        {status === 'done' && runId && !replayEvents && (
          <>{' '}<a href={`/api/runs/${encodeURIComponent(runId)}/export`} download>Baixar replay (JSON)</a></>
        )}
      </p>
      {startError && <p role="alert">{startError}</p>}
      <p>Status: {statusText}</p>

      <div>
        {events.map((e, i) => {
          if (e.type === 'notice') return <p key={i}><small><em>{e.text}</em></small></p>;
          if (e.type === 'error') return <p key={i} role="alert"><small>Erro: {e.message}</small></p>;
          if (e.type !== 'message') return null;
          const customer = e.turn.role === 'customer';
          return (
            <div key={i} style={{ textAlign: customer ? 'left' : 'right', margin: '8px 0' }}>
              <strong>{customer ? 'Cliente' : 'Bot'}</strong>
              <div>{e.turn.content}</div>
            </div>
          );
        })}
      </div>

      {verdict && (
        <section>
          <h2>Veredito: {verdict.verdict === 'Incompleto' ? 'Teste incompleto' : verdict.verdict}</h2>
          <p>Score: {verdict.score}</p>
          {verdict.violations.length === 0 ? <p>Nenhuma violação.</p> : (
            <ul>
              {verdict.violations.map((v, i) => (
                <li key={i}>
                  <strong>[{v.severity}] {v.rule}</strong> (turno {v.turn}): &ldquo;{v.excerpt}&rdquo; — {v.reason}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
