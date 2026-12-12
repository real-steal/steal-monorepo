import { PERSONA_LABELS } from '@/lib/personas';
import { getStore } from '@/lib/stores';
import type { PersonaId, StoreId } from '@/lib/types';

type Query = Record<string, string | string[] | undefined>;
export type TestQuery = { ok: true; storeId: StoreId; personaId: PersonaId; runId: string | undefined } | { ok: false; reason: 'store' | 'persona' };

export const buildTestUrl = (storeId: StoreId, personaId: PersonaId): string => `/teste?loja=${storeId}&persona=${personaId}`;

const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined);

export function parseTestQuery(q: Query): TestQuery {
  const store = getStore(one(q.loja) ?? '');
  if (!store) return { ok: false, reason: 'store' };
  const persona = one(q.persona);
  if (persona === undefined || !Object.hasOwn(PERSONA_LABELS, persona)) return { ok: false, reason: 'persona' };
  return { ok: true, storeId: store.id, personaId: persona as PersonaId, runId: one(q.run) || undefined };
}
