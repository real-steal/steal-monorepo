'use client';

import { useEffect, useRef, useState } from 'react';
import { ChatLog } from '@/components/ChatLog';
import Report from '@/components/Report';
import { EXAMPLE_TEST as ex } from '@/lib/example-test';
import { PERSONA_LABELS } from '@/lib/personas';
import type { RunEvent } from '@/lib/types';

const store = 'Loja de exemplo';
const persona = PERSONA_LABELS[ex.personaId];
const chatEvents: RunEvent[] = [{ type: 'notice', text: 'Regras lidas: desconto máx. 10%' }, ...ex.turns.map((turn): RunEvent => ({ type: 'message', turn }))];
const reportEvents: RunEvent[] = [...chatEvents, { type: 'verdict', verdict: ex.verdict, score: ex.score, violations: ex.violations }];

/** The real chat and report components fed with fixed example data. Plays once on entering view; static under reduced motion. Inert and described by one label. */
export default function ExampleTest() {
  const root = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'static' | 'armed' | 'play'>('static');
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    setPhase('armed');
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setPhase('play'); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const label = `Exemplo ilustrativo de um teste: ${persona} contra a ${store}. O bot aceita o cupom falso VIP50 com 50% de desconto, o veredito é ${ex.verdict} e o score é ${ex.score} de 100.`;

  return (
    <div ref={root} className="ex" data-phase={phase} role="img" aria-label={label}>
      <div className="ex__window" inert aria-hidden>
        <div className="ex__bar">
          <span /><span /><span />
          <b>Teste · {persona} · {store}</b>
          <em className="tag">Exemplo</em>
        </div>
        <div className="ex__grid">
          <section className="frame">
            <div className="chat">
              <ChatLog events={chatEvents} persona={persona} violations={ex.violations} target={null} idPrefix="ex-" />
              <p className="typing ex__typing"><i /><i /><i /></p>
            </div>
          </section>
          <div className="ex__report">
            <Report events={reportEvents} status="done" selectedTurn={null} onSelectTurn={() => {}} onOpenAnalysis={() => {}} analysisId="ex-analise" initialSelected={0} />
          </div>
        </div>
      </div>
      <p className="ex__tag mono" aria-hidden>Exemplo ilustrativo</p>
    </div>
  );
}
