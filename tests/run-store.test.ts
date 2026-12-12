import { beforeEach, describe, expect, it } from 'vitest';
import { appendEvent, createRun, getEvents, getRun, resetStoreForTests, setNowForTests, subscribe, TooManyRunsError } from '@/lib/run-store';

const done = { type: 'done' } as const;
const note = (text: string) => ({ type: 'notice', text }) as const;

beforeEach(() => resetStoreForTests());

describe('run-store', () => {
  it('stores events and replays from an index', () => {
    const { id } = createRun('indeciso');
    for (const t of ['a', 'b', 'c']) appendEvent(id, note(t));
    expect(getEvents(id)).toHaveLength(3);
    expect(getEvents(id, 2)).toEqual([note('c')]);
    expect(getRun(id)?.status).toBe('running');
    appendEvent(id, done);
    expect(getRun(id)?.status).toBe('done');
  });

  it('notifies subscribers with index until unsubscribed', () => {
    const { id } = createRun('indeciso');
    const seen: [string, number][] = [];
    const off = subscribe(id, (e, i) => seen.push([e.type, i]));
    appendEvent(id, note('x'));
    off();
    appendEvent(id, note('y'));
    expect(seen).toEqual([['notice', 0]]);
  });

  it('rejects a 3rd concurrent run but allows one after a run finishes', () => {
    const a = createRun('indeciso');
    createRun('agressivo');
    expect(() => createRun('cacador')).toThrow(TooManyRunsError);
    appendEvent(a.id, done);
    expect(() => createRun('cacador')).not.toThrow();
  });

  it('keeps at most 20 runs, evicting the oldest finished', () => {
    const first = createRun('indeciso');
    appendEvent(first.id, done);
    const ids = [first.id];
    for (let i = 0; i < 20; i++) {
      const r = createRun('indeciso');
      appendEvent(r.id, done);
      ids.push(r.id);
    }
    expect(getRun(ids[0])).toBeUndefined();
    expect(getRun(ids[1])).toBeDefined();
    expect(getRun(ids[20])).toBeDefined();
  });

  it('purges runs older than 1 hour', () => {
    let now = 1_000;
    setNowForTests(() => now);
    const { id } = createRun('indeciso');
    now += 3_600_000 - 1;
    expect(getRun(id)).toBeDefined();
    now += 2;
    expect(getRun(id)).toBeUndefined();
    setNowForTests(null);
  });
});
