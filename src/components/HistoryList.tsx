'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import CaseModal from '@/components/CaseModal';
import Modal from '@/components/Modal';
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
        <span className="eyebrow">{store}{isImported(c) && <> · <span className="tag">Importado</span></>}</span>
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

type Ask = { kind: 'one'; c: SavedCase } | { kind: 'all' };

export default function HistoryList() {
  const [cases, setCases] = useState<SavedCase[] | null>(null); // null until the browser storage is read
  const [open, setOpen] = useState<SavedCase | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<string[]>([]);

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const lines: string[] = [];
    const show = () => setStatus([...lines]);
    let first: SavedCase | null = null;
    for (const file of Array.from(files)) {
      const at = lines.push(`${file.name}: Analisando…`) - 1;
      show();
      try {
        const res = await fetch('/api/import', { method: 'POST', body: await file.text() });
        const data = (await res.json().catch(() => ({}))) as { error?: string; id?: string; persona?: SavedCase['persona']; storeId?: SavedCase['storeId']; events?: RunEvent[] };
        if (!res.ok || !data.events || !data.persona || !data.storeId) {
          lines[at] = `${file.name}: ${data.error ?? 'Não foi possível importar este arquivo.'}`;
        } else {
          const c: SavedCase = { version: 1, id: `import-${data.id ?? 'conversa'}-${Date.now().toString(36)}`, savedAt: new Date().toISOString(), persona: data.persona, storeId: data.storeId, events: data.events };
          saveCase(browserStorage(), c);
          first ??= c;
          lines[at] = `${file.name}: Importado e analisado.`;
        }
      } catch {
        lines[at] = `${file.name}: Falha de rede ao importar.`;
      }
      show();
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
          <button type="button" className="pill pill--sm pill--ghost" onClick={() => fileInput.current?.click()}>Importar conversa (JSON)</button>
        {cases && cases.length > 0 && (
          <button type="button" className="pill pill--sm pill--ghost" onClick={(e) => { opener.current = e.currentTarget; setAsk({ kind: 'all' }); }}>
            Limpar histórico
          </button>
        )}
        </div>
      </div>
      <div aria-live="polite" className="small">{status.map((l, i) => <p key={i}>{l}</p>)}</div>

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
