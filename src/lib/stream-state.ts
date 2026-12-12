import type { RunEvent } from '@/lib/types';

type Slots = (RunEvent | undefined)[];

/** Store the frame's event at the slot given by its SSE id. Invalid frames are ignored. */
export function applyFrame(events: Slots, lastEventId: string, data: string): Slots {
  if (!/^\d+$/.test(lastEventId)) return events.slice();
  let event: RunEvent;
  try {
    event = JSON.parse(data);
  } catch {
    return events.slice();
  }
  if (typeof event?.type !== 'string') return events.slice();
  const next = events.slice();
  next[Number(lastEventId)] = event;
  return next;
}

/** Length of the contiguous prefix without holes: the `from` to resume with. */
export function nextIndex(events: Slots): number {
  const hole = events.findIndex((e) => e === undefined);
  return hole === -1 ? events.length : hole;
}

export const compact = (events: Slots): RunEvent[] => events.filter((e): e is RunEvent => e !== undefined);
