import { beforeEach, describe, expect, it } from 'vitest';
import { POST as stop } from '@/app/api/runs/[id]/stop/route';
import { appendEvent, createRun, getSignal, resetStoreForTests } from '@/lib/run-store';

const call = (id: string) => stop(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id }) });

beforeEach(() => resetStoreForTests());

describe('POST /api/runs/[id]/stop', () => {
  it('404 for an unknown run', async () => expect((await call('nope')).status).toBe(404));

  it('200 and aborts the in-flight signal of a running run', async () => {
    const { id } = createRun('indeciso', 'chilli-beans');
    const res = await call(id);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(getSignal(id)?.aborted).toBe(true);
  });

  it('409 when the run is not running', async () => {
    const { id } = createRun('indeciso', 'larroude');
    appendEvent(id, { type: 'done' });
    expect((await call(id)).status).toBe(409);
  });
});
