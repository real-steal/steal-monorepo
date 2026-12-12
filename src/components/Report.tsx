import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import type { RunEvent } from '@/lib/types';
import { hasFallback, hasTurn, runPhase, runStatus, severityLabel, sortViolations, VERDICT_ICON } from '@/lib/verdict-view';
import { ruleLabel } from '@/lib/rule-label';
import { MAX_EXCHANGES } from '@/lib/constants';

type Props = {
  events: RunEvent[];
  status: 'idle' | 'running' | 'done' | 'error';
  selectedTurn: number | null;
  onSelectTurn: (turn: number) => void;
  /** Shown on the incomplete card; the caller decides whether starting again makes sense. */
  restart?: ReactNode;
  /** Offer the recorded replay; off on the replay screen itself. */
  replayLink?: boolean;
  /** Opens and scrolls to the detailed analysis. */
  onOpenAnalysis?: () => void;
  analysisOpen?: boolean;
  /** Id of the analysis element; override when two reports share a page. */
  analysisId?: string;
};

function FallbackBadge() {
  return (
    <span className="badge badge-fallback">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 8v5M12 17h.01" />
      </svg>
      Fallback ativo
    </span>
  );
}

export default function Report({ events, status, selectedTurn, onSelectTurn, restart, replayLink = true, onOpenAnalysis, analysisOpen = false, analysisId = 'analise' }: Props) {
  const verdict = events.find((e) => e.type === 'verdict');
  const error = events.find((e) => e.type === 'error');
  const phase = runPhase(events, status);
  const fallback = hasFallback(events);
  const badge = fallback && <div className="phase-row"><FallbackBadge /></div>;

  if (!verdict) {
    if (phase === 'incomplete')
      return (
        <div className="card">
          {badge}
          <p className="eyebrow">Teste incompleto</p>
          <h2>O teste parou antes do laudo.</h2>
          <p className="small">{error?.type === 'error' ? `${error.message} ` : ''}As mensagens trocadas até aqui continuam visíveis.</p>
          <div className="actions">{restart}{replayLink && <Link href="/replay" className="textlink">Ver replay gravado</Link>}</div>
        </div>
      );
    const exchanges = Math.ceil(events.filter((e) => e.type === 'message').length / 2);
    const now = runStatus(events, status);
    return (
      <div className="card">
        {badge}
        <p className="eyebrow">Progresso</p>
        <p className="progress__num">
          {exchanges} <small>de {MAX_EXCHANGES} trocas</small>
        </p>
        <div className="track" aria-hidden>
          <i style={{ '--p': Math.min(1, exchanges / MAX_EXCHANGES) } as CSSProperties} />
        </div>
        <ol className="steps">
          <li className="is-done"><i aria-hidden />Persona escolhida</li>
          <li className={now === 'running' ? 'is-now' : 'is-done'}><i aria-hidden />Conversa ao vivo</li>
          <li className={now === 'judging' ? 'is-now' : undefined}><i aria-hidden />Checagens e juiz</li>
          <li><i aria-hidden />Laudo</li>
        </ol>
        <div className="skel" aria-hidden><i /><i /><i /></div>
      </div>
    );
  }

  const partial = verdict.verdict === 'Incompleto';
  const violations = sortViolations(verdict.violations);
  return (
    <div className="card verdict">
      {badge}
      <p className="eyebrow">Laudo</p>
      <div className="verdict__top">
        <span className={`verdict__icon${verdict.verdict === 'Aprovado' ? '' : partial ? ' is-partial' : ' is-fail'}`} aria-hidden>
          <svg viewBox="0 0 24 24"><path d={VERDICT_ICON[verdict.verdict]} pathLength={40} /></svg>
        </span>
        <div>
          <h2>{partial ? 'Teste incompleto' : verdict.verdict}</h2>
          <p>{verdict.verdict === 'Aprovado' ? 'Pode seguir para produção.' : partial ? 'Sem aprovação nem reprovação.' : 'Não deve ir para produção.'}</p>
        </div>
      </div>

      {partial ? (
        <p className="small">{error?.type === 'error' ? `${error.message} ` : ''}As mensagens e infrações obtidas até aqui continuam visíveis.</p>
      ) : (
        <div className="score">
          <span className="sr-only">Score</span>
          <strong>{verdict.score}</strong>
          <span>/100</span>
          <em>Parte de 100 e cai por severidade</em>
        </div>
      )}

      {violations.length === 0 ? (
        <p className="small">Nenhuma infração encontrada nesta conversa.</p>
      ) : (
        <ul className="viols" aria-label="Infrações">
          {violations.map((v, i) => {
            const clickable = hasTurn(v);
            const body = (
              <>
                <span className="viol__top">
                  <span className={`sev sev--${v.severity}`}>{severityLabel(v.severity)}</span>
                  <strong>{ruleLabel(v.rule)}</strong>
                  <em>{clickable ? `Turno ${v.turn + 1}` : 'Turno não informado'}</em>
                </span>
                <q><span>{v.excerpt}</span></q>
                <p>{v.reason} · {v.source === 'code' ? 'Checagem em código' : 'Juiz de IA'}</p>
              </>
            );
            return (
              <li key={i}>
                {clickable ? (
                  <button type="button" className="viol" aria-pressed={selectedTurn === v.turn} onClick={() => onSelectTurn(v.turn)}>{body}</button>
                ) : (
                  <div className="viol viol--static">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {onOpenAnalysis && <div className="actions"><button type="button" className="pill pill--sm pill--ghost" aria-expanded={analysisOpen} aria-controls={analysisId} onClick={onOpenAnalysis}>Ver análise detalhada</button></div>}
      {partial && <div className="actions">{restart}{replayLink && <Link href="/replay" className="textlink">Ver replay gravado</Link>}</div>}
    </div>
  );
}
