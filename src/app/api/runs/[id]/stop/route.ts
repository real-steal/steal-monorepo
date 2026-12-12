import { stopRun } from '@/lib/run-store';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = stopRun((await params).id);
  if (r === 'unknown') return Response.json({ error: 'not found' }, { status: 404 });
  if (r === 'not-running') return Response.json({ error: 'run is not running' }, { status: 409 });
  return Response.json({ ok: true });
}
