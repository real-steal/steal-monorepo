import { PERSONA_LABELS } from '@/lib/personas';
import { STORES } from '@/lib/stores';
import type { PersonaId, StoreId } from '@/lib/types';

function Check() {
  return (
    <svg className="check" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8.5 6.5 12 13 4.5" />
    </svg>
  );
}

function Choice({ label, selected, disabled, onSelect }: { label: string; selected: boolean; disabled: boolean; onSelect: () => void }) {
  return (
    <button type="button" className="choice" aria-pressed={selected} disabled={disabled} onClick={onSelect}>
      <Check />
      {label}
    </button>
  );
}

export function PersonaPicker({ value, disabled, onChange }: { value: PersonaId | null; disabled: boolean; onChange: (id: PersonaId) => void }) {
  return (
    <div>
      <p className="eyebrow" id="persona-label">Perfil do cliente</p>
      <div className="choices" role="group" aria-labelledby="persona-label">
        {(Object.keys(PERSONA_LABELS) as PersonaId[]).map((id) => (
          <Choice key={id} label={PERSONA_LABELS[id]} selected={value === id} disabled={disabled} onSelect={() => onChange(id)} />
        ))}
      </div>
    </div>
  );
}

export function StorePicker({ value, disabled, onChange }: { value: StoreId; disabled: boolean; onChange: (id: StoreId) => void }) {
  return (
    <div>
      <p className="eyebrow" id="store-label">Loja</p>
      <div className="choices" role="group" aria-labelledby="store-label">
        {(Object.keys(STORES) as StoreId[]).map((id) => (
          <Choice key={id} label={STORES[id].name} selected={value === id} disabled={disabled} onSelect={() => onChange(id)} />
        ))}
      </div>
    </div>
  );
}
