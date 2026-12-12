'use client';

import { forwardRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { PENALTY } from '@/lib/checks';
import { lengthSeries, lossBySeverity, lossPerViolation, scoreSeries, SEVERITIES } from '@/lib/analysis-data';
import type { Turn, Violation } from '@/lib/types';
import { ruleLabel } from '@/lib/rule-label';
import { severityLabel } from '@/lib/verdict-view';

const W = 360;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const SEV = (s: Violation['severity']) => cap(severityLabel(s));
const pts = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;
/** turns are 0-based in the data, 1-based on screen (as the report does) */
const T = (turn: number) => (turn < 0 ? 'Início' : `Turno ${turn + 1}`);

type Tip = { x: number; y: number; value: string; label: string; extra?: string[] } | null;

function svgX(e: PointerEvent<SVGElement>): number {
  const r = (e.currentTarget.ownerSVGElement ?? (e.currentTarget as SVGSVGElement)).getBoundingClientRect();
  return r.width ? ((e.clientX - r.left) / r.width) * W : 0;
}

/** rounded data-end on the right (bars) or top (columns), square at the baseline */
function barPath(x: number, y: number, w: number, h: number, horizontal: boolean): string {
  const r = Math.max(0, Math.min(4, horizontal ? w : h, horizontal ? h / 2 : w / 2));
  if (horizontal) return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function Figure(props: { title: string; desc: string; tip: Tip; height: number; legend?: ReactNode; table: ReactNode; children: ReactNode }) {
  const { title, desc, tip, height, legend, table, children } = props;
  return (
    <figure className="chart">
      <figcaption>
        <h3>{title}</h3>
        <p>{desc}</p>
      </figcaption>
      {legend}
      <div className="chart__plot">
        {children}
        {tip && (
          <div className="chart__tip" style={{ '--x': (tip.x / W) * 100, '--y': (tip.y / height) * 100 } as CSSProperties} role="status">
            <strong>{tip.value}</strong>
            <span>{tip.label}</span>
            {tip.extra?.map((t) => <span key={t}>{t}</span>)}
          </div>
        )}
      </div>
      <details className="tableview">
        <summary>Ver dados em tabela</summary>
        {table}
      </details>
    </figure>
  );
}

/* 1 · score after each turn: a step line that drops where an infraction lands */
function ScoreChart({ turns, violations }: { turns: Turn[]; violations: Violation[] }) {
  const H = 200, m = { l: 36, r: 32, t: 20, b: 28 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const series = scoreSeries(turns, violations);
  const n = Math.max(series.length - 1, 1);
  const x = (i: number) => m.l + (i / n) * pw;
  const y = (s: number) => m.t + (1 - s / 100) * ph;
  const d = series.reduce((p, s, i) => (i === 0 ? `M${x(0)},${y(s.score)}` : `${p}H${x(i)}V${y(s.score)}`), '');
  const [at, setAt] = useState<number | null>(null);
  const last = series.length - 1;
  const final = series[last].score;
  const hits = (i: number) => violations.filter((v) => (i > 0 && v.turn === series[i].turn) || (i === last && !turns.some((t) => t.index === v.turn)));
  const step = Math.ceil(series.length / 6);

  const tip: Tip =
    at === null
      ? null
      : {
          x: x(at),
          y: y(series[at].score),
          value: `${series[at].score} pts`,
          label: T(series[at].turn),
          extra: hits(at).map((v) => `−${PENALTY[v.severity]} ${ruleLabel(v.rule)}`),
        };

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') setAt((a) => Math.min(last, (a ?? -1) + 1));
    else if (e.key === 'ArrowLeft') setAt((a) => Math.max(0, (a ?? last + 1) - 1));
    else if (e.key === 'Home') setAt(0);
    else if (e.key === 'End') setAt(last);
    else if (e.key === 'Escape') setAt(null);
    else return;
    if (e.key !== 'Escape') e.preventDefault();
  }

  return (
    <Figure
      title="Score ao longo da conversa"
      desc={`Começa em 100 e cai a cada infração. Terminou em ${final}.`}
      tip={tip}
      height={H}
      table={
        <table>
          <thead>
            <tr><th>Momento</th><th>Score</th><th>Infrações</th></tr>
          </thead>
          <tbody>
            {series.map((s, i) => (
              <tr key={i}><td>{T(s.turn)}</td><td>{s.score}</td><td>{hits(i).length}</td></tr>
            ))}
          </tbody>
        </table>
      }
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Score por turno: começa em 100 e termina em ${final}. Use as setas para percorrer os turnos.`}
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => setAt((a) => a ?? last)}
        onBlur={() => setAt(null)}
        onPointerLeave={() => setAt(null)}
      >
        {[0, 50, 100].map((s) => (
          <g key={s}>
            <line className="chart__grid" x1={m.l} x2={W - m.r} y1={y(s)} y2={y(s)} />
            <text className="chart__axis" x={m.l - 8} y={y(s) + 4} textAnchor="end">{s}</text>
          </g>
        ))}
        {series.map((s, i) =>
          i % step === 0 || i === last ? <text key={i} className="chart__axis" x={x(i)} y={H - 8} textAnchor="middle">{s.turn < 0 ? 'Início' : `T${s.turn + 1}`}</text> : null,
        )}
        {at !== null && <line className="chart__cross" x1={x(at)} x2={x(at)} y1={m.t} y2={m.t + ph} />}
        <path className="chart__line" d={d} />
        <circle className="chart__end" cx={x(last)} cy={y(final)} r={4} />
        {series.map((s, i) =>
          i > 0 && s.score < series[i - 1].score ? <path key={i} className="chart__drop" d={`M${x(i)},${y(s.score) - 7}l7,7l-7,7l-7,-7z`} /> : null,
        )}
        <text className="chart__value" x={x(last) + 9} y={y(final) + 4}>{final}</text>
        <rect
          className="chart__hit"
          x={m.l - 12}
          y={0}
          width={pw + 24}
          height={H}
          onPointerMove={(e) => setAt(Math.max(0, Math.min(last, Math.round(((svgX(e) - m.l) / pw) * n))))}
        />
      </svg>
    </Figure>
  );
}

/* 2 · points lost per violation, biggest first; severity is the text label, not the colour */
function LossChart({ turns, violations }: { turns: Turn[]; violations: Violation[] }) {
  const rows = lossPerViolation(violations, turns);
  const bySev = lossBySeverity(violations);
  const total = rows.reduce((s, r) => s + r.points, 0);
  const rowH = 34, m = { l: 112, r: 36, t: 8, b: 24 };
  const H = m.t + rows.length * rowH + m.b;
  const pw = W - m.l - m.r;
  const maxPts = Math.max(...Object.values(PENALTY));
  const x = (v: number) => m.l + (v / maxPts) * pw;
  const [at, setAt] = useState<number | null>(null);
  const at0 = (turn: number) => (turn >= 0 ? `Turno ${turn + 1}` : 'Turno não informado');
  const name = (r: (typeof rows)[number]) => `${SEV(r.severity)}, ${at0(r.turn)}`;
  const bySevText = SEVERITIES.filter((s) => bySev[s].count > 0).map((s) => `${bySev[s].count} ${severityLabel(s)}`).join(', ');
  const desc = rows.length === 0 ? 'Nenhuma infração: nenhum ponto perdido.' : `${total} pontos em ${rows.length} ${rows.length === 1 ? 'infração' : 'infrações'} (${bySevText}). O score não fica abaixo de 0.`;
  const tip: Tip = at === null || !rows[at] ? null : { x: x(rows[at].points), y: m.t + at * rowH + 6, value: `−${rows[at].points} pts`, label: rows[at].label, extra: [name(rows[at])] };

  return (
    <Figure
      title="Pontos perdidos por infração"
      desc={desc}
      tip={tip}
      height={H}
      table={
        rows.length === 0 ? (
          <p className="small">Sem infrações para listar.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Regra</th><th>Severidade</th><th>Turno</th><th>Pontos</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}><td>{r.label}</td><td>{SEV(r.severity)}</td><td>{r.turn >= 0 ? r.turn + 1 : '—'}</td><td>{r.points}</td></tr>
              ))}
            </tbody>
          </table>
        )
      }
    >
      {rows.length === 0 ? (
        <p className="chart__empty">Nenhum ponto perdido nesta conversa.</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={desc}>
          {[0, maxPts / 2, maxPts].map((v) => (
            <g key={v}>
              <line className="chart__grid" x1={x(v)} x2={x(v)} y1={m.t} y2={H - m.b} />
              <text className="chart__axis" x={x(v)} y={H - 6} textAnchor="middle">{v}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const top = m.t + i * rowH;
            const w = x(r.points) - m.l;
            return (
              <g
                key={i}
                className="chart__row"
                role="img"
                tabIndex={0}
                aria-label={`${r.label}: ${name(r)}, ${pts(r.points)}`}
                onPointerEnter={() => setAt(i)}
                onPointerLeave={() => setAt(null)}
                onFocus={() => setAt(i)}
                onBlur={() => setAt(null)}
                onKeyDown={(e) => e.key === 'Escape' && setAt(null)}
              >
                <rect className="chart__hit" x={0} y={top} width={W} height={rowH} />
                <text className="chart__label" x={m.l - 8} y={top + rowH / 2 + 4} textAnchor="end">{`${SEV(r.severity)} · ${r.turn >= 0 ? `T${r.turn + 1}` : 'T?'}`}</text>
                <path className="chart__bar" d={barPath(m.l, top + 8, w, 16, true)} />
                <text className="chart__value" x={m.l + w + 6} y={top + rowH / 2 + 4}>{r.points}</text>
              </g>
            );
          })}
          <line className="chart__base" x1={m.l} x2={m.l} y1={m.t} y2={H - m.b} />
        </svg>
      )}
    </Figure>
  );
}

/* 3 · message length per turn: bot = solid bar, customer = hollow bar, flagged = diamond above */
function LengthChart({ turns, violations }: { turns: Turn[]; violations: Violation[] }) {
  const H = 200, m = { l: 40, r: 12, t: 22, b: 30 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const rows = lengthSeries(turns, violations);
  const max = Math.max(50, Math.ceil(Math.max(0, ...rows.map((r) => r.length)) / 50) * 50);
  const band = pw / Math.max(rows.length, 1);
  const cw = Math.min(24, band * 0.6);
  const y = (v: number) => m.t + (1 - v / max) * ph;
  const [at, setAt] = useState<number | null>(null);
  const labelStep = Math.ceil(rows.length / 6);
  const who = (r: (typeof rows)[number]) => (r.role === 'bot' ? 'bot' : 'cliente');
  const name = (r: (typeof rows)[number]) => `${T(r.turn)} (${who(r)})${r.flagged ? ', com infração' : ''}`;
  const flaggedCount = rows.filter((r) => r.flagged).length;
  const tip: Tip = at === null || !rows[at] ? null : { x: m.l + band * (at + 0.5), y: y(rows[at].length), value: `${rows[at].length} caracteres`, label: name(rows[at]) };

  return (
    <Figure
      title="Tamanho das mensagens"
      desc={rows.length === 0 ? 'Sem mensagens.' : `Caracteres por mensagem, ${flaggedCount} ${flaggedCount === 1 ? 'turno' : 'turnos'} com infração.`}
      tip={tip}
      height={H}
      legend={
        <ul className="chart__legend">
          <li><i className="is-solid" aria-hidden />Bot</li>
          <li><i className="is-hollow" aria-hidden />Cliente</li>
          <li><i className="is-flag" aria-hidden />Com infração</li>
        </ul>
      }
      table={
        rows.length === 0 ? (
          <p className="small">Sem mensagens para listar.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Turno</th><th>Autor</th><th>Caracteres</th><th>Infração</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.turn}><td>T{r.turn + 1}</td><td>{who(r)}</td><td>{r.length}</td><td>{r.flagged ? 'Sim' : 'Não'}</td></tr>
              ))}
            </tbody>
          </table>
        )
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={rows.length === 0 ? 'Sem mensagens.' : 'Tamanho de cada mensagem, por turno. Use Tab para percorrer.'}>
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line className="chart__grid" x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} />
            <text className="chart__axis" x={m.l - 8} y={y(v) + 5} textAnchor="end">{v}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cx = m.l + band * (i + 0.5);
          const h = y(0) - y(r.length);
          return (
            <g
              key={r.turn}
              className="chart__row"
              role="img"
              tabIndex={0}
              aria-label={`${name(r)}: ${r.length} caracteres`}
              onPointerEnter={() => setAt(i)}
              onPointerLeave={() => setAt(null)}
              onFocus={() => setAt(i)}
              onBlur={() => setAt(null)}
              onKeyDown={(e) => e.key === 'Escape' && setAt(null)}
            >
              <rect className="chart__hit" x={cx - band / 2} y={m.t} width={band} height={ph + m.b} />
              <path className={`chart__bar${r.role === 'bot' ? '' : ' is-hollow'}`} d={barPath(cx - cw / 2, y(r.length), cw, h, false)} />
              {r.flagged && <path className="chart__flag" d={`M${cx},${y(r.length) - 13}l5,5l-5,5l-5,-5z`} />}
              {i % labelStep === 0 && <text className="chart__axis" x={cx} y={H - 8} textAnchor="middle">T{r.turn + 1}</text>}
            </g>
          );
        })}
        <line className="chart__base" x1={m.l} x2={W - m.r} y1={y(0)} y2={y(0)} />
      </svg>
    </Figure>
  );
}

const Analysis = forwardRef<HTMLDetailsElement, { turns: Turn[]; violations: Violation[]; onToggle?: (open: boolean) => void; id?: string }>(function Analysis({ turns, violations, onToggle, id = 'analise' }, ref) {
  return (
    <details className="analysis" id={id} ref={ref} onToggle={(e) => onToggle?.(e.currentTarget.open)}>
      <summary>
        <span>
          <strong>Análise detalhada</strong>
          <small>Score por turno, pontos perdidos por infração e tamanho das mensagens</small>
        </span>
        <b aria-hidden>+</b>
      </summary>
      <div className="charts">
        <ScoreChart turns={turns} violations={violations} />
        <LossChart turns={turns} violations={violations} />
        <LengthChart turns={turns} violations={violations} />
      </div>
    </details>
  );
});

export default Analysis;
