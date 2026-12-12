'use client';

import { useRef, useState } from 'react';
import Analysis from '@/components/Analysis';
import { ChatLog } from '@/components/ChatLog';
import Modal from '@/components/Modal';
import Report from '@/components/Report';
import { SourceIcon } from '@/components/SourceIcon';
import { VerdictBadge } from '@/components/VerdictBadge';
import { caseSummary, type SavedCase } from '@/lib/case-history';
import { formatCaseDate } from '@/lib/case-view';
import { scrollBehavior } from '@/lib/motion';
import { PERSONA_LABELS } from '@/lib/personas';
import { storeName } from '@/lib/store-ui';

const ID = 'case-modal'; // prefix of every id in here, so nothing collides with the page

/** A saved case: the conversation, the report and the analysis charts, all read from the stored events. */
export default function CaseModal({ c, onClose }: { c: SavedCase; onClose: () => void }) {
  const [target, setTarget] = useState<number | null>(null);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const analysisRef = useRef<HTMLDetailsElement>(null);
  const persona = PERSONA_LABELS[c.persona];
  const s = caseSummary(c);
  const turns = c.events.flatMap((e) => (e.type === 'message' ? [e.turn] : []));
  const violations = c.events.find((e) => e.type === 'verdict')?.violations ?? [];
  // Same as the live view, but the turn is looked up inside the dialog: it scrolls its own box, never the page.
  const goToTurn = (index: number) => {
    setTarget(index);
    root.current?.querySelector(`#${ID}-turn-${index}`)?.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
  };
  const openAnalysis = () => {
    const el = analysisRef.current;
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
    el.querySelector('summary')?.focus({ preventScroll: true });
  };

  return (
    <Modal wide titleId={`${ID}-title`} title={`${storeName(c.storeId)} · ${persona}`} onClose={onClose}>
      <div className="modal__body" ref={root}>
        <p className="modal__meta">
          {c.id.startsWith('import-') && <span className="hcase__head"><SourceIcon imported /><span className="tag">Importado</span></span>}
          <VerdictBadge verdict={s.verdict} />
          <span>{s.verdict === 'Incompleto' ? 'Sem score' : `Score ${s.score}/100`}</span>
          <span>{formatCaseDate(c.savedAt)}</span>
        </p>
        <div className="modal__grid">
          <section className="frame" aria-label="Conversa salva">
            <div className="chat" role="log" aria-label="Mensagens do teste salvo">
              <ChatLog events={c.events} persona={persona} violations={violations} target={target} idPrefix={`${ID}-`} />
            </div>
          </section>
          <Report events={c.events} status="done" selectedTurn={target} onSelectTurn={goToTurn} onOpenAnalysis={openAnalysis} analysisOpen={analysisOpen} analysisId={`${ID}-analise`} />
        </div>
        <Analysis ref={analysisRef} id={`${ID}-analise`} onToggle={setAnalysisOpen} turns={turns} violations={violations} />
      </div>
    </Modal>
  );
}
