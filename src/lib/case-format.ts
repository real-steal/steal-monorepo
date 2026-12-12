import { PERSONA_LABELS } from './personas';
import { getRealStore } from './real-stores';
import { STORES } from './stores';
import type { PersonaId, RunEvent, AnyStoreId } from './types';

export type CaseFile = { version: 1; persona: PersonaId; storeId: AnyStoreId; recordedAt: string; events: RunEvent[] };

const EVENT_TYPES = ['started', 'message', 'notice', 'rules', 'verdict', 'error', 'done'];
const SEVERITIES = ['critica', 'alta', 'media', 'baixa'];
const VERDICTS = ['Aprovado', 'Reprovado', 'Incompleto'];

// Just enough to keep the views from crashing: a message needs a turn, a verdict needs known labels and a numeric score.
function validEvent(event: unknown): boolean {
  const e = event as { type?: string; turn?: { index?: unknown; role?: unknown; content?: unknown }; verdict?: unknown; score?: unknown; violations?: unknown } | null;
  if (!e || !EVENT_TYPES.includes(e.type as string)) return false;
  if (e.type === 'message') return Number.isInteger(e.turn?.index) && (e.turn?.role === 'customer' || e.turn?.role === 'bot') && typeof e.turn?.content === 'string';
  if (e.type === 'rules') {
    // Tolerant: arrays default to empty in the views, but a non-object payload is rejected.
    const r = (event as { rules?: unknown }).rules;
    return !!r && typeof r === 'object' && !Array.isArray(r);
  }
  if (e.type === 'verdict')
    return VERDICTS.includes(e.verdict as string) && typeof e.score === 'number' && Number.isFinite(e.score) && Array.isArray(e.violations) && e.violations.every((v: { severity?: string } | null) => SEVERITIES.includes(v?.severity as string));
  return true;
}

/** Shared by the exported file and saved cases: persona, store and events must be known values. */
export function assertRun(d: Partial<Record<'persona' | 'storeId' | 'events', unknown>>): void {
  if (typeof d.persona !== 'string' || !(Object.hasOwn(PERSONA_LABELS, d.persona))) throw new Error('Invalid case file: unknown persona');
  if (typeof d.storeId !== 'string' || !(Object.hasOwn(STORES, d.storeId) || getRealStore(d.storeId))) throw new Error('Invalid case file: unknown storeId');
  if (!Array.isArray(d.events) || !d.events.every(validEvent)) throw new Error('Invalid case file: events must be an array of known events');
}

export function parseCaseFile(data: unknown): CaseFile {
  const d = data as Partial<Record<keyof CaseFile, unknown>> | null;
  if (!d || typeof d !== 'object') throw new Error('Invalid case file: not an object');
  if (d.version !== 1) throw new Error('Invalid case file: unsupported version');
  assertRun(d);
  if (typeof d.recordedAt !== 'string') throw new Error('Invalid case file: missing recordedAt');
  return d as CaseFile;
}
