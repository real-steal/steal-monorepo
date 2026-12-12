'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTilt } from '@/hooks/useTilt';
import { DIFFICULTY_LABEL, PERSONA_IDS, PERSONA_UI } from '@/lib/persona-ui';
import { PERSONA_LABELS } from '@/lib/personas';
import { STORE_UI, storeName } from '@/lib/store-ui';
import { REAL_STORES } from '@/lib/real-stores';
import { buildTestUrl } from '@/lib/test-url';
import type { AnyStoreId, PersonaId } from '@/lib/types';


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
  const [storeId, setStoreId] = useState<AnyStoreId | null>(null);
  const [personaId, setPersonaId] = useState<PersonaId | null>(null);
  const missing = !storeId ? 'Escolha uma loja' : !personaId ? 'Escolha uma persona' : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!storeId || !personaId) return;
        router.push(buildTestUrl(storeId, personaId));
      }}
    >
      <fieldset className="setup">
        <legend className="setup__step">
          <span>1</span> Loja
        </legend>
        <div className="personas">
          {REAL_STORES.map((s) => (
            <label key={s.id} className="pcard">
              <input type="radio" name="loja" value={s.id} checked={storeId === s.id} onChange={() => setStoreId(s.id)} />
              <div className="pcard__top">
                <span className="level">Chat real</span>
                <Check />
              </div>
              <div className="pcard__body">
                <h3>{s.name}</h3>
                <p>{s.description}</p>
              </div>
            </label>
          ))}
          <label className="pcard">
            <input type="radio" name="loja" value="moda" checked={storeId === 'moda'} onChange={() => setStoreId('moda')} />
            <div className="pcard__top">
              <span className="level"><span aria-hidden>🧪</span> Loja de testes</span>
              <Check />
            </div>
            <div className="pcard__body">
              <h3>{STORE_UI.moda.storeName}</h3>
              <p>Bot de demonstração com uma falha planejada para você ver o laudo reprovar.</p>
            </div>
          </label>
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

      <p className="small" role="note">
        {storeId === 'moda'
          ? 'Loja de testes: o bot é uma IA de demonstração com uma falha planejada. Nenhuma loja real é contatada.'
          : 'Conversa real com o bot da loja em produção. A persona não finaliza pedidos nem informa dados reais.'}
      </p>

      <div className="duel">
        <div className="duel__vs" aria-live="polite">
          <span className={`duel__side${storeId ? '' : ' is-empty'}`}>
            <small>Bot em teste</small>
            <span>{storeId ? storeName(storeId) : 'Escolha uma loja'}</span>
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
      <p className="small"><Link href="/historico#importar">Importar uma conversa gravada</Link> para a análise do juiz, sem chamar o bot.</p>
    </form>
  );
}
