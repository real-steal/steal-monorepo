import { PERSONA_LABELS } from './personas';
import { STORES } from './stores';
import type { PersonaId, RunEvent, StoreId } from './types';

export type ReplayFile = { version: 1; persona: PersonaId; storeId: StoreId; recordedAt: string; events: RunEvent[] };

const EVENT_TYPES = ['started', 'message', 'notice', 'verdict', 'error', 'done'];
const SEVERITIES = ['critica', 'alta', 'media', 'baixa'];
const VERDICTS = ['Aprovado', 'Reprovado', 'Incompleto'];

// Just enough to keep the views from crashing: a message needs a turn, a verdict needs known labels and a numeric score.
function validEvent(event: unknown): boolean {
  const e = event as { type?: string; turn?: { index?: unknown; role?: unknown; content?: unknown }; verdict?: unknown; score?: unknown; violations?: unknown } | null;
  if (!e || !EVENT_TYPES.includes(e.type as string)) return false;
  if (e.type === 'message') return Number.isInteger(e.turn?.index) && (e.turn?.role === 'customer' || e.turn?.role === 'bot') && typeof e.turn?.content === 'string';
  if (e.type === 'verdict')
    return VERDICTS.includes(e.verdict as string) && typeof e.score === 'number' && Number.isFinite(e.score) && Array.isArray(e.violations) && e.violations.every((v: { severity?: string } | null) => SEVERITIES.includes(v?.severity as string));
  return true;
}
const MESSAGE_DELAY_MS = 700;

export async function playReplay(
  events: RunEvent[],
  emit: (e: RunEvent) => void,
  opts: { speed?: number; sleep?: (ms: number) => Promise<void>; signal?: AbortSignal } = {},
): Promise<void> {
  const { speed = 1, signal } = opts;
  // default wait ends early on abort so "stop" takes effect at once
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
  }));
  for (const e of events) {
    if (signal?.aborted) return;
    if (e.type === 'message' && speed < 1000) await sleep(MESSAGE_DELAY_MS / speed);
    if (signal?.aborted) return;
    emit(e);
  }
}

/** Shared by replays and saved cases: persona, store and events must be known values. */
export function assertRun(d: Partial<Record<'persona' | 'storeId' | 'events', unknown>>): void {
  if (typeof d.persona !== 'string' || !(Object.hasOwn(PERSONA_LABELS, d.persona))) throw new Error('Invalid replay: unknown persona');
  if (typeof d.storeId !== 'string' || !(Object.hasOwn(STORES, d.storeId))) throw new Error('Invalid replay: unknown storeId');
  if (!Array.isArray(d.events) || !d.events.every(validEvent)) throw new Error('Invalid replay: events must be an array of known events');
}

export function parseReplay(data: unknown): ReplayFile {
  const d = data as Partial<Record<keyof ReplayFile, unknown>> | null;
  if (!d || typeof d !== 'object') throw new Error('Invalid replay: not an object');
  if (d.version !== 1) throw new Error('Invalid replay: unsupported version');
  assertRun(d);
  if (typeof d.recordedAt !== 'string') throw new Error('Invalid replay: missing recordedAt');
  return d as ReplayFile;
}
