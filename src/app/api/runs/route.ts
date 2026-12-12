import { PERSONA_LABELS } from '@/lib/personas';
import { MissingKeyError, startRun } from '@/lib/run-service';
import { TooManyRunsError } from '@/lib/run-store';
import { REAL_STORES, getRealStore } from '@/lib/real-stores';
import { getStore } from '@/lib/stores';
import type { PersonaId } from '@/lib/types';

export async function POST(request: Request) {
  let body: { persona?: unknown; storeId?: unknown; webhookUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'invalid JSON' }, { status: 400 });
  }
  const { persona, storeId = REAL_STORES[0].id, webhookUrl } = body ?? {};
  if (typeof persona !== 'string' || !Object.hasOwn(PERSONA_LABELS, persona)) return Response.json({ error: 'invalid persona' }, { status: 400 });
  // Demo stores are not selectable (CA33); the code path stays reachable only under test.
  const store = getRealStore(storeId) ?? (process.env.NODE_ENV === 'test' ? getStore(String(storeId)) : undefined);
  if (!store) return Response.json({ error: 'loja inválida' }, { status: 400 });
  if (webhookUrl !== undefined && typeof webhookUrl !== 'string') return Response.json({ error: 'URL do webhook inválida' }, { status: 400 });
  if (typeof webhookUrl === 'string' && webhookUrl.length > 2048) return Response.json({ error: 'URL do webhook muito longa' }, { status: 400 });
  try {
    return Response.json(startRun(persona as PersonaId, store.id, typeof webhookUrl === 'string' ? webhookUrl.trim() || undefined : undefined), { status: 201 });
  } catch (err) {
    if (err instanceof TooManyRunsError) return Response.json({ error: err.message }, { status: 429 });
    if (err instanceof MissingKeyError) {
      console.error('OPENCODE_API_KEY is not set');
      return Response.json({ error: 'server misconfigured' }, { status: 500 });
    }
    throw err;
  }
}
