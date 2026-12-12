import { describe, expect, it } from 'vitest';
import { applyFrame, compact, nextIndex } from '@/lib/stream-state';
import type { RunEvent } from '@/lib/types';

const n = (text: string): RunEvent => ({ type: 'notice', text });
const frame = (events: (RunEvent | undefined)[], id: string, e: RunEvent | string) =>
  applyFrame(events, id, typeof e === 'string' ? e : JSON.stringify(e));

describe('applyFrame', () => {
  it('stores in-order frames', () => {
    let s: (RunEvent | undefined)[] = [];
    s = frame(s, '0', n('a'));
    s = frame(s, '1', n('b'));
    expect(s).toEqual([n('a'), n('b')]);
  });

  it('keeps one copy on a duplicate id and returns a new array', () => {
    const s = frame([], '0', n('a'));
    const t = frame(s, '0', n('a'));
    expect(t).toEqual([n('a')]);
    expect(t).not.toBe(s);
  });

  it('fills the slot of an out-of-order frame', () => {
    const s = frame(frame([], '0', n('a')), '2', n('c'));
    expect(s[1]).toBeUndefined();
    expect(frame(s, '1', n('b'))).toEqual([n('a'), n('b'), n('c')]);
  });

  it('ignores empty, non-integer and negative ids', () => {
    const s = [n('a')];
    for (const id of ['', '1.5', 'x', '-1', ' ']) expect(frame(s, id, n('z'))).toEqual([n('a')]);
  });

  it('ignores unparseable JSON', () => {
    expect(frame([n('a')], '1', '{oops')).toEqual([n('a')]);
  });
});

describe('nextIndex / compact', () => {
  it('nextIndex stops at the first hole', () => {
    expect(nextIndex([])).toBe(0);
    expect(nextIndex([n('a'), n('b')])).toBe(2);
    expect(nextIndex([n('a'), undefined, n('c')])).toBe(1);
    expect(nextIndex([undefined, n('b')])).toBe(0);
  });

  it('compact drops holes', () => {
    expect(compact([n('a'), undefined, n('c')])).toEqual([n('a'), n('c')]);
  });
});
