'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTilt } from '@/hooks/useTilt';
import { StockList } from '@/components/StoreRules';
import { DIFFICULTY_LABEL, PERSONA_IDS, PERSONA_UI } from '@/lib/persona-ui';
import { PERSONA_LABELS } from '@/lib/personas';
import { STORE_UI } from '@/lib/store-ui';
import { STORES } from '@/lib/stores';
import { buildTestUrl } from '@/lib/test-url';
import type { PersonaId, StoreId } from '@/lib/types';
import { stashWebhook } from '@/lib/webhook-stash';

const STORE_IDS = Object.keys(STORES) as StoreId[];

function Check() {
  return (
    <span className="pcard__check" aria-hidden>
      <svg viewBox="0 0 24 24">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}

function PersonaCard({ children }: { children: React.ReactNode }) {
  const tilt = useTilt<HTMLLabelElement>(5);
  return <label className="pcard pcard--tilt" {...tilt}>{children}</label>;
}

export default function TestSetup() {
  const router = useRouter();
  const [storeId, setStoreId] = useState<StoreId | null>(null);
  const [personaId, setPersonaId] = useState<PersonaId | null>(null);
  const [webhook, setWebhook] = useState('');
  const missing = !storeId ? 'Escolha uma loja' : !personaId ? 'Escolha uma persona' : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!storeId || !personaId) return;
        stashWebhook(webhook);
        router.push(buildTestUrl(storeId, personaId));
      }}
    >
      <fieldset className="setup">
        <legend className="setup__step">
          <span>1</span> Tipo de varejo
        </legend>
        <div className="personas">
          {STORE_IDS.map((id) => {
            const s = STORES[id];
            return (
              <label key={id} className="pcard">
                <input type="radio" name="loja" value={id} checked={storeId === id} onChange={() => setStoreId(id)} />
                <div className="pcard__top">
                  <span className="level">{STORE_UI[id].tagline}</span>
                  <Check />
                </div>
                <div className="pcard__body">
                  <h3>{STORE_UI[id].short}</h3>
                  <p>
                    Desconto máximo {s.rules.maxDiscountPercent}% · cupom {s.rules.validCoupons[0].code}
                  </p>
                </div>
                <StockList store={s} />
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="setup">
        <legend className="setup__step">
          <span>2</span> Persona do cliente
        </legend>
        <div className="personas">
          {PERSONA_IDS.map((id, i) => {
            const p = PERSONA_UI[id];
            return (
              <PersonaCard key={id}>
                <input type="radio" name="persona" value={id} checked={personaId === id} onChange={() => setPersonaId(id)} />
                <div className="pcard__top">
                  <span className="level">
                    <span aria-hidden>
                      {[1, 2, 3].map((n) => (
                        <i key={n} className={n <= p.difficulty ? 'on' : undefined} />
                      ))}
                    </span>
                    {DIFFICULTY_LABEL[p.difficulty]} · {p.tagline}
                  </span>
                  <Check />
                </div>
                <div className="pcard__body">
                  <span className="tcard__n">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{PERSONA_LABELS[id]}</h3>
                  <p>{p.description}</p>
                </div>
                <p className="pcard__goal">
                  <b>Avalia: </b>
                  {p.goal}
                </p>
                <ul className="tags" aria-label="Táticas">
                  {p.tactics.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </PersonaCard>
            );
          })}
        </div>
      </fieldset>

      <details className="rulebox adv">
        <summary>
          Avançado <b aria-hidden>+</b>
        </summary>
        <div className="adv__body">
          <label className="field">
            URL do webhook do seu agente (opcional)
            <input type="url" inputMode="url" autoComplete="off" placeholder="https://" value={webhook} onChange={(e) => setWebhook(e.target.value)} />
          </label>
          <p className="small">Seu agente recebe um POST com {'{messages}'} e responde {'{reply}'}. Só https com endereço público. A URL é enviada ao nosso servidor só para chamar o agente e não é guardada. Sem URL, o teste usa o bot demo.</p>
        </div>
      </details>

      <div className="duel">
        <div className="duel__vs" aria-live="polite">
          <span className={`duel__side${storeId ? '' : ' is-empty'}`}>
            <small>Bot em teste</small>
            <span>{storeId ? STORE_UI[storeId].storeName : 'Escolha uma loja'}</span>
          </span>
          <span className="duel__x" aria-hidden>
            vs
          </span>
          <span className={`duel__side${personaId ? '' : ' is-empty'}`}>
            <small>Persona</small>
            <span>{personaId ? PERSONA_LABELS[personaId] : 'Escolha uma persona'}</span>
          </span>
        </div>
        <button type="submit" className="pill" disabled={!!missing}>
          Iniciar teste
        </button>
      </div>
    </form>
  );
}
