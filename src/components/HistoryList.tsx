'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import CaseModal from '@/components/CaseModal';
import Modal from '@/components/Modal';
import { SourceIcon } from '@/components/SourceIcon';
import { VerdictBadge } from '@/components/VerdictBadge';
import { browserStorage, caseSummary, clearCases, deleteCase, listCases, markDeleted, saveCase, type SavedCase } from '@/lib/case-history';
import { formatCaseDate } from '@/lib/case-view';
import type { RunEvent } from '@/lib/types';
import { PERSONA_LABELS } from '@/lib/personas';
import { storeName } from '@/lib/store-ui';

export const isImported = (c: { id: string }) => c.id.startsWith('import-');
const plural = (n: number) => `${n} ${n === 1 ? 'infração' : 'infrações'}`;

export function CaseCard({ c, onOpen, onDelete }: { c: SavedCase; onOpen: (opener: HTMLElement) => void; onDelete: (opener: HTMLElement) => void }) {
  const s = caseSummary(c);
  const store = storeName(c.storeId);
  const persona = PERSONA_LABELS[c.persona];
  return (
    <li className="hcase">
      <button type="button" className="hcase__open" onClick={(e) => onOpen(e.currentTarget)}>
        <span className="hcase__head">
          <SourceIcon imported={isImported(c)} />
          <span className="eyebrow">{store}{isImported(c) && <> · <span className="tag">Importado</span></>}</span>
        </span>
        <strong className="hcase__persona">{persona}</strong>
        <span className="hcase__stats">
          <VerdictBadge verdict={s.verdict} />
          <span>{s.verdict === 'Incompleto' ? 'Sem score' : `Score ${s.score}/100`}</span>
          <span>{plural(s.violationCount)}</span>
        </span>
        <time className="small" dateTime={c.savedAt}>{formatCaseDate(c.savedAt)}</time>
        <span className="hcase__cue">Ver conversa <span aria-hidden>→</span></span>
      </button>
      <button type="button" className="textlink hcase__del" aria-label={`Apagar teste: ${store}, ${persona}`} onClick={(e) => onDelete(e.currentTarget)}>
        Apagar
      </button>
    </li>
  );
}

export function EmptyHistory() {
  return (
    <div className="empty">
      <p className="eyebrow">Nenhum teste salvo</p>
      <h2>Seu histórico está vazio.</h2>
      <p className="lead">Cada teste ao vivo concluído aparece aqui. Monte um teste para começar ou importe uma conversa gravada (JSON) usando o botão acima.</p>
      <Link href="/#personas" className="pill">Montar teste</Link>
    </div>
  );
}

export type ImportJob = { name: string; phase: 'wait' | 'run' | 'ok' | 'err'; start: number; secs?: number; message?: string; verdict?: string; score?: number; c?: SavedCase };
const stage = (secs: number) => (secs < 1 ? 'Lendo o arquivo…' : secs < 4 ? 'Lendo as regras da loja…' : 'Analisando a conversa com o juiz…');

export function ImportProgress({ jobs, now, onOpen }: { jobs: ImportJob[]; now: number; onOpen: (c: SavedCase) => void }) {
  if (!jobs.length) return <div aria-live="polite" />;
  const done = jobs.filter((j) => j.phase === 'ok' || j.phase === 'err').length;
  return (
    <section className="iprog" aria-label="Importação de conversas">
      <p className="small" aria-live="polite">{done < jobs.length ? `Analisando ${done + 1} de ${jobs.length}…` : `Importação concluída: ${jobs.filter((j) => j.phase === 'ok').length} de ${jobs.length}.`}</p>
      <ul className="iprog__list">
        {jobs.map((j, i) => {
          const secs = j.phase === 'run' ? Math.max(0, Math.floor((now - j.start) / 1000)) : (j.secs ?? 0);
          return (
            <li key={i} className={`iprog__row iprog__row--${j.phase}`}>
              <strong className="iprog__name">{j.name}</strong>
              {j.phase === 'wait' && <span className="small">Na fila</span>}
              {j.phase === 'run' && (
                <>
                  <span className="small">{stage(secs)} <span className="iprog__secs">{secs}s</span></span>
                  <span className="iprog__bar" role="progressbar" aria-label={`Analisando ${j.name}`}><span className="iprog__fill" /><span className="iprog__dots" aria-hidden>…</span></span>
                </>
              )}
              {j.phase === 'ok' && (
                <span className="iprog__done">
                  <span className="small">Concluído: {j.verdict} · {j.score}</span>
                  {j.c && <button type="button" className="pill pill--sm pill--ghost" onClick={() => onOpen(j.c!)}>Abrir</button>}
                </span>
              )}
              {j.phase === 'err' && <span className="small iprog__err" role="alert">{j.message}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type Ask = { kind: 'one'; c: SavedCase } | { kind: 'all' };

export default function HistoryList() {
  const [cases, setCases] = useState<SavedCase[] | null>(null); // null until the browser storage is read
  const [open, setOpen] = useState<SavedCase | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [now, setNow] = useState(0);
  const busy = jobs.some((j) => j.phase === 'run' || j.phase === 'wait');
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [busy]);

  const importFiles = async (files: FileList | null) => {
    if (!files?.length || busy) return;
    const list = Array.from(files);
    const rows: ImportJob[] = list.map((f) => ({ name: f.name, phase: 'wait', start: 0 }));
    const set = (i: number, j: ImportJob) => { rows[i] = j; setJobs([...rows]); };
    setJobs([...rows]);
    let first: SavedCase | null = null;
    for (const [i, file] of list.entries()) {
      const start = Date.now();
      setNow(start);
      set(i, { name: file.name, phase: 'run', start });
      try {
        const res = await fetch('/api/import', { method: 'POST', body: await file.text() });
        const data = (await res.json().catch(() => ({}))) as { error?: string; id?: string; persona?: SavedCase['persona']; storeId?: SavedCase['storeId']; events?: RunEvent[] };
        if (!res.ok || !data.events || !data.persona || !data.storeId) {
          set(i, { name: file.name, phase: 'err', start, secs: Math.round((Date.now() - start) / 1000), message: data.error ?? 'Não foi possível importar este arquivo.' });
        } else {
          const c: SavedCase = { version: 1, id: `import-${data.id ?? 'conversa'}-${Date.now().toString(36)}`, savedAt: new Date().toISOString(), persona: data.persona, storeId: data.storeId, events: data.events };
          saveCase(browserStorage(), c);
          first ??= c;
          const sm = caseSummary(c);
          set(i, { name: file.name, phase: 'ok', start, secs: Math.round((Date.now() - start) / 1000), verdict: sm.verdict, score: sm.score, c });
        }
      } catch {
        set(i, { name: file.name, phase: 'err', start, message: 'Falha de rede ao importar.' });
      }
    }
    setCases(listCases(browserStorage()));
    if (first) setOpen(first);
  };

  // Storage exists only in the browser: reading it after mount keeps the server HTML and the first client render equal.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setCases(listCases(browserStorage())), []);

  // The dialog's own focus restore does not know the card; the opener is kept for it.
  const close = (set: (v: null) => void) => () => {
    set(null);
    const el = opener.current;
    if (el?.isConnected) el.focus();
    else document.getElementById('conteudo')?.focus();
  };
  const confirm = () => {
    if (!ask) return;
    const storage = browserStorage();
    if (ask.kind === 'all') {
      markDeleted(storage, (cases ?? []).map((c) => c.id));
      clearCases(storage);
    } else {
      markDeleted(storage, ask.c.id);
      deleteCase(storage, ask.c.id);
    }
    setCases(listCases(browserStorage()));
    setAsk(null);
    // the card is gone: hand focus to the page
    document.getElementById('conteudo')?.focus();
  };

  return (
    <>
      <div className="run__head">
        <div>
          <p className="eyebrow">Histórico</p>
          <h1>Histórico de testes</h1>
          <p className="lead">Os testes concluídos ficam salvos só neste navegador, até 30: os mais antigos saem primeiro. Outro navegador ou aparelho não os vê.</p>
        </div>
        <div className="actions" id="importar">
          <input ref={fileInput} type="file" accept="application/json,.json" multiple hidden onChange={(e) => { void importFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" className="pill pill--sm pill--ghost" disabled={busy} aria-busy={busy} onClick={() => fileInput.current?.click()}>Importar conversa (JSON)</button>
        {cases && cases.length > 0 && (
          <button type="button" className="pill pill--sm pill--ghost" onClick={(e) => { opener.current = e.currentTarget; setAsk({ kind: 'all' }); }}>
            Limpar histórico
          </button>
        )}
        </div>
      </div>
      <ImportProgress jobs={jobs} now={now} onOpen={(c) => setOpen(c)} />

      {cases === null ? (
        <p className="small" role="status">Carregando o histórico…</p>
      ) : cases.length === 0 ? (
        <EmptyHistory />
      ) : (
        <ul className="hgrid" aria-label="Testes salvos">
          {cases.map((c) => (
            <CaseCard key={c.id} c={c} onOpen={(el) => { opener.current = el; setOpen(c); }} onDelete={(el) => { opener.current = el; setAsk({ kind: 'one', c }); }} />
          ))}
        </ul>
      )}

      {open && <CaseModal c={open} onClose={close(setOpen)} />}
      {ask && (
        <Modal
          titleId="history-confirm-title"
          title={ask.kind === 'all' ? 'Limpar o histórico?' : 'Apagar este teste?'}
          onClose={close(setAsk)}
        >
          <div className="modal__body">
            <p>
              {ask.kind === 'all'
                ? `Isso apaga ${cases?.length ?? 0} ${cases?.length === 1 ? 'teste salvo' : 'testes salvos'} deste navegador. Não dá para desfazer.`
                : `Isso apaga ${storeName(ask.c.storeId)} · ${PERSONA_LABELS[ask.c.persona]} (${formatCaseDate(ask.c.savedAt)}) deste navegador. Não dá para desfazer.`}
            </p>
            <div className="actions">
              <button type="button" className="pill pill--sm" onClick={confirm}>{ask.kind === 'all' ? 'Limpar histórico' : 'Apagar teste'}</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
