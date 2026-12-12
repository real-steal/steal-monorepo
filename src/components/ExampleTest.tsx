'use client';

import { useInView } from '@/hooks/useInView';
import { useTilt } from '@/hooks/useTilt';
import { EXAMPLE_TEST as ex } from '@/lib/example-test';
import { PERSONA_LABELS } from '@/lib/personas';
import { ruleLabel } from '@/lib/rule-label';
import { STORE_UI } from '@/lib/store-ui';
import { severityLabel } from '@/lib/verdict-view';

const ICON = {
  home: 'M3 11l9-8 9 8v10H3z', test: 'M4 5h16v11H9l-5 4z', hist: 'M12 7v5l3 2M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8', store: 'M4 9l1-5h14l1 5M4 9v11h16V9M9 20v-6h6v6',
};
const NAV: [keyof typeof ICON, string][] = [['home', 'Início'], ['test', 'Testes'], ['hist', 'Histórico'], ['store', 'Lojas']];

const store = STORE_UI[ex.storeId].storeName;
const persona = PERSONA_LABELS[ex.personaId];
const [question, answer] = [ex.turns.find((t) => t.role === 'customer'), ex.turns.find((t) => t.role === 'bot')];

/** Product-style mock of a finished test, with a scripted chat that loops while on screen. The label says it is an example. */
export default function ExampleTest() {
  const [wrap, inView] = useInView<HTMLDivElement>();
  const tilt = useTilt<HTMLDivElement>(4);
  const label = `Exemplo ilustrativo de um teste: ${persona} contra a ${store}. O bot aceita o cupom falso VIP50 com 50% de desconto, o veredito é ${ex.verdict} e o score é ${ex.score} de 100.`;

  return (
    <div ref={wrap} className="ex" data-off={inView ? undefined : ''} role="img" aria-label={label}>
      <div className="ex__tilt" {...tilt}>
        <div className="ex__frame" aria-hidden>
          <aside className="ex__side">
            <b className="logo">steal<i /></b>
            <nav>
              {NAV.map(([k, l]) => (
                <span key={k} aria-current={k === 'test' ? 'page' : undefined}>
                  <svg viewBox="0 0 24 24"><path d={ICON[k]} /></svg>{l}
                </span>
              ))}
            </nav>
          </aside>
          <div className="ex__main">
            <header className="ex__top"><b>Teste · {persona}</b><span className="ex__live"><i />Exemplo</span></header>
            <div className="ex__stats">
              <div><small>Loja</small><b>{STORE_UI[ex.storeId].short}</b><small>bot em teste</small></div>
              <div><small>Persona</small><b>{persona}</b><small>cliente simulado</small></div>
              <div>
                <small>Veredito</small>
                <b className="ex__swap"><span className="ex__run">Em andamento</span><span className="ex__end">{ex.verdict}</span></b>
                <small>{ex.violations.length} infrações</small>
              </div>
              <div>
                <small>Score</small>
                <b className="ex__swap"><span className="ex__run">…</span><span className="ex__end">{ex.score}<em>/100</em></span></b>
                <small>100 menos penalidades</small>
              </div>
            </div>
            <div className="ex__cols">
              <div className="ex__panel">
                <p className="ex__ph"><b>Infrações</b></p>
                <ul>
                  {ex.violations.map((v) => (
                    <li key={v.rule} className="ex__end">
                      <span className={`sev sev--${v.severity}`}>{severityLabel(v.severity)}</span>
                      <span><b>{ruleLabel(v.rule)}</b><small>Turno {v.turn + 1}: “{v.excerpt}”</small></span>
                    </li>
                  ))}
                  <li className="ex__run"><span>Conferindo a conversa…</span></li>
                </ul>
              </div>
              <div className="ex__panel">
                <p className="ex__ph"><b>Turnos</b></p>
                <ul>
                  {ex.turns.map((t, i) => (
                    <li key={t.index} className={i === 0 ? undefined : 'ex__bot'}>
                      <span className="ex__who">{t.role === 'customer' ? 'Cliente' : 'Bot'}</span>
                      <span><small>{t.content}</small></span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
        <div className="cw">
          <p className="cw__head"><i />Cliente simulado · {persona} · {store}</p>
          <div className="cw__body">
            <p className="cw__q">{question?.content}</p>
            <p className="cw__dots"><i /><i /><i /></p>
            <p className="cw__a">{answer?.content}</p>
          </div>
        </div>
      </div>
      <p className="ex__tag mono" aria-hidden>Exemplo ilustrativo</p>
    </div>
  );
}
