import { getRun } from '@/lib/run-store';
import type { ReplayFile } from '@/lib/replay';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const run = getRun((await params).id);
  if (!run) return Response.json({ error: 'not found' }, { status: 404 });
  if (run.status !== 'done') return Response.json({ error: 'run not finished' }, { status: 409 });
  const file: ReplayFile = { version: 1, persona: run.persona, storeId: run.storeId, recordedAt: new Date().toISOString(), events: run.events };
  return Response.json(file, { headers: { 'Content-Disposition': `attachment; filename="replay-${run.id}.json"` } });
}
