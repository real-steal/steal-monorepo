import { getEvents, getRun, subscribe } from '@/lib/run-store';
import type { RunEvent } from '@/lib/types';

const msg = (e: RunEvent, i: number) => `id: ${i}\ndata: ${JSON.stringify(e)}\n\n`;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = getRun(id);
  if (!run) return Response.json({ error: 'not found' }, { status: 404 });
  const n = Number(new URL(request.url).searchParams.get('from'));
  const from = Number.isInteger(n) && n > 0 ? n : 0;
  const enc = new TextEncoder();
  let off = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        off();
        try { controller.close(); } catch { /* already cancelled by the client */ }
      };
      // Subscribe first, buffering, so no event is lost between replay and live.
      let replaying = true;
      const live: [RunEvent, number][] = [];
      let next = from;
      const send = (e: RunEvent, i: number) => {
        if (closed || i < next) return;
        next = i + 1;
        controller.enqueue(enc.encode(msg(e, i)));
        if (e.type === 'done') close();
      };
      off = subscribe(id, (e, i) => (replaying ? live.push([e, i]) : send(e, i)));
      getEvents(id, from).forEach((e, k) => send(e, from + k));
      replaying = false;
      live.forEach(([e, i]) => send(e, i));
      if (run.status === 'done') close();
      request.signal.addEventListener('abort', close);
      if (request.signal.aborted) close();
    },
    cancel: () => off(),
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' } });
}
