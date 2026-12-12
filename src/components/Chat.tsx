'use client';

import { useState } from 'react';
import { useRunStream } from '@/hooks/useRunStream';
import { PERSONAS } from '@/lib/personas';
import type { PersonaId } from '@/lib/types';

const START_ERRORS: Record<number, string> = {
  400: 'Pedido inválido. Escolha um perfil e tente de novo.',
  429: 'Já há 2 testes em andamento. Aguarde um terminar.',
  500: 'Erro no servidor. Tente novamente mais tarde.',
};

export default function Chat() {
  const [persona, setPersona] = useState<PersonaId | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const { events, status } = useRunStream(runId);

  const verdict = events.find((e) => e.type === 'verdict');
  const busy = starting || status === 'running';
  const statusText =
    status === 'idle' ? 'Aguardando'
    : status === 'running' ? 'Em andamento'
    : status === 'error' ? 'Erro'
    : verdict?.verdict === 'Incompleto' ? 'Incompleto'
    : 'Concluído';

  async function start() {
    if (!persona) return;
    setStarting(true);
    setStartError(null);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona }),
      });
      if (res.status === 201) setRunId((await res.json()).id);
      else setStartError(START_ERRORS[res.status] ?? 'Não foi possível iniciar o teste.');
    } catch {
      setStartError('Não foi possível iniciar o teste.');
    } finally {
      setStarting(false);
    }
  }

  return (
    <main>
      <h1>Simulador de Agentes</h1>
      <div role="group" aria-label="Perfil do cliente">
        {(Object.keys(PERSONAS) as PersonaId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={persona === id}
            onClick={() => setPersona(id)}
            style={persona === id ? { outline: '3px solid currentColor', fontWeight: 'bold' } : undefined}
          >
            {persona === id ? '[x] ' : ''}{PERSONAS[id].label}
          </button>
        ))}
      </div>
      <p>
        <button type="button" disabled={busy || !persona} onClick={start}>Iniciar Teste</button>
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
