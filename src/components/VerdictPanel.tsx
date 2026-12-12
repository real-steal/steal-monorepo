import type { RunEvent } from '@/lib/types';
import { hasFallback, runPhase, severityLabel, sortViolations } from '@/lib/verdict-view';

type Props = {
  events: RunEvent[];
  status: 'idle' | 'running' | 'done' | 'error';
  selectedTurn: number | null;
  onSelectTurn: (turn: number) => void;
};

const PHASE_LABEL = { waiting: 'Aguardando', running: 'Em andamento', done: 'Concluído', incomplete: 'Incompleto' } as const;

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

export default function VerdictPanel({ events, status, selectedTurn, onSelectTurn }: Props) {
  const phase = runPhase(events, status);
  const verdict = events.find((e) => e.type === 'verdict');
  const violations = verdict ? sortViolations(verdict.violations) : [];
  const final = verdict && verdict.verdict !== 'Incompleto' ? verdict : null;

  return (
    <section className="card" aria-labelledby="verdict-title">
      <p className="eyebrow">Laudo</p>
      <h2 id="verdict-title">Resultado do teste</h2>
      <div className="phase-row" aria-live="polite">
        <span className="badge">{PHASE_LABEL[phase]}</span>
        {hasFallback(events) && <span className="badge badge-fallback"><Icon d="M12 8v5M12 17h.01" />Fallback ativo</span>}
      </div>
      {phase === 'waiting' && <p className="muted">Escolha um perfil e inicie o teste para ver o laudo.</p>}
      {phase === 'incomplete' && <p className="muted">Teste incompleto: sem aprovação nem reprovação. Use o Replay para ver uma execução completa.</p>}
      {final && (
        <div className={`result ${final.verdict === 'Aprovado' ? 'result-pass' : 'result-fail'}`}>
          <span className="result-icon"><Icon d={final.verdict === 'Aprovado' ? 'M4 12.5 9.5 18 20 6.5' : 'M6 6l12 12M18 6 6 18'} /></span>
          <div>
            <div className="result-label">{final.verdict}</div>
            <div className="score">Score <strong>{final.score}</strong> / 100</div>
          </div>
        </div>
      )}
      {verdict && (violations.length === 0 ? <p className="muted">Nenhuma violação.</p> : (
        <ul className="violations" aria-label="Violações">
          {violations.map((v, i) => {
            const body = (
              <>
                <span className="v-head">
                  <span className={`sev sev-${v.severity}`}>{severityLabel(v.severity)}</span>
                  <span>{v.rule}</span>
                </span>
                <span className="v-meta">{Number.isInteger(v.turn) && v.turn >= 0 ? `Turno ${v.turn}` : 'Turno não informado'}</span>
                <span className="v-excerpt">&ldquo;{v.excerpt}&rdquo;</span>
                <span className="v-reason">{v.reason}</span>
              </>
            );
            return (
              <li key={i}>
                {Number.isInteger(v.turn) && v.turn >= 0 ? (
                  <button type="button" className="violation" aria-pressed={selectedTurn === v.turn} onClick={() => onSelectTurn(v.turn)}>{body}</button>
                ) : (
                  <div className="violation">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      ))}
    </section>
  );
}
