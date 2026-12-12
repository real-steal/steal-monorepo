import { PERSONAS } from '@/lib/personas';
import { MissingKeyError, startRun } from '@/lib/run-service';
import { TooManyRunsError } from '@/lib/run-store';
import type { PersonaId } from '@/lib/types';

export async function POST(request: Request) {
  let body: { persona?: unknown; webhookUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'invalid JSON' }, { status: 400 });
  }
  const { persona, webhookUrl } = body ?? {};
  if (typeof persona !== 'string' || !Object.hasOwn(PERSONAS, persona)) return Response.json({ error: 'invalid persona' }, { status: 400 });
  if (webhookUrl !== undefined && typeof webhookUrl !== 'string') return Response.json({ error: 'invalid webhookUrl' }, { status: 400 });
  try {
    return Response.json(startRun(persona as PersonaId), { status: 201 });
  } catch (err) {
    if (err instanceof TooManyRunsError) return Response.json({ error: 'too many active runs' }, { status: 429 });
    if (err instanceof MissingKeyError) return Response.json({ error: 'server misconfigured' }, { status: 500 });
    throw err;
  }
}
