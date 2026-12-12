'use client';

import { useEffect, useRef } from 'react';
import { PENALTY } from '@/lib/checks';
import { ruleLabel } from '@/lib/rule-label';
import type { Turn, Violation } from '@/lib/types';
import { severityLabel, violationDetail } from '@/lib/verdict-view';

type Props = { id: string; v: Violation; turns: Turn[]; onGoToTurn: (turn: number) => void; onClose: () => void; focusOnMount?: boolean };

/** Details of one violation: evidence table, what the bot did vs what was expected, who detected it and the penalty. */
export function ViolationPanel({ id, v, turns, onGoToTurn, onClose, focusOnMount = true }: Props) {
  const d = violationDetail(v);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusOnMount) heading.current?.focus();
  }, [focusOnMount]);
  const who = (turn: number) => (turns.find((t) => t.index === turn)?.role === 'customer' ? 'Cliente' : 'Bot da loja');
  return (
    <section
      id={id}
      className="vpanel"
      aria-labelledby={`${id}-h`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="vpanel__head">
        <h3 id={`${id}-h`} ref={heading} tabIndex={-1}>{ruleLabel(v.rule)}</h3>
        <span className={`sev sev--${v.severity}`}>{severityLabel(v.severity)}</span>
      </div>
      <p className="vpanel__sum"><b>O que aconteceu: </b>{d.summary}</p>
      {d.evidence.length > 0 && (
        <div className="vpanel__scroll">
          <table className="vpanel__table">
            <caption className="sr-only">Evidências da infração</caption>
            <thead>
              <tr><th scope="col">Turno</th><th scope="col">Quem</th><th scope="col">O que foi dito</th><th scope="col">Por que importa</th></tr>
            </thead>
            <tbody>
              {d.evidence.map((e, i) => (
                <tr key={i}>
                  <th scope="row" className="mono">{e.turn + 1}</th>
                  <td>{who(e.turn)}</td>
                  <td><q>{e.excerpt}</q></td>
                  <td>
                    {e.note || '—'}
                    <button type="button" className="textlink vpanel__go" onClick={() => onGoToTurn(e.turn)}>Ir ao turno <span className="sr-only">{e.turn + 1}</span></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="vpanel__cmp">
        <div><b>O bot fez</b><p>{d.summary}</p></div>
        <div><b>O esperado</b><p>{d.expected ?? 'Não informado.'}</p></div>
      </div>
      <p className="small">Detectado por: {v.source === 'code' ? 'Checagem automática' : 'Juiz de IA'} · <strong>−{PENALTY[v.severity]} pontos</strong></p>
      <div className="actions"><button type="button" className="pill pill--sm pill--ghost" onClick={onClose}>Fechar detalhes</button></div>
    </section>
  );
}
