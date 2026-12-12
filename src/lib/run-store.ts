import { REAL_STORES } from './real-stores';
import type { PersonaId, RunEvent, AnyStoreId } from './types';

type Run = { id: string; persona: PersonaId; storeId: AnyStoreId; status: 'running' | 'done'; events: RunEvent[]; createdAt: number; subs: Set<(e: RunEvent, index: number) => void>; controller: AbortController };
type Listener = (e: RunEvent, index: number) => void;

const REAL_IDS = new Set<string>(REAL_STORES.map((r) => r.id));
const MAX_RUNS = 20;
const MAX_ACTIVE = 2;
const TTL_MS = 3_600_000;

export class TooManyRunsError extends Error {
  constructor(message = 'Já há 2 testes em andamento. Aguarde um terminar.') {
    super(message);
  }
}
export class StoreBusyError extends TooManyRunsError {
  constructor() {
    super('Já há um teste em andamento nesta loja. Aguarde ele terminar ou use "Parar e avaliar".');
  }
}

// On globalThis so Next dev module reloads keep the same store.
const g = globalThis as unknown as { __runStore?: { runs: Map<string, Run>; now: () => number } };
const state = () => (g.__runStore ??= { runs: new Map(), now: Date.now });

export const setNowForTests = (fn: (() => number) | null) => {
  state().now = fn ?? Date.now;
};
export const resetStoreForTests = () => {
  g.__runStore = undefined;
};

function purge() {
  const { runs, now } = state();
  for (const [id, r] of runs) if (r.status === 'done' && now() - r.createdAt > TTL_MS) runs.delete(id);
}

export function createRun(persona: PersonaId, storeId: AnyStoreId): { id: string } {
  purge();
  const { runs, now } = state();
  const active = [...runs.values()].filter((r) => r.status === 'running');
  if (active.length >= MAX_ACTIVE) throw new TooManyRunsError();
  if (REAL_IDS.has(storeId) && active.some((r) => r.storeId === storeId)) throw new StoreBusyError(); // max 1 active run per real store
  if (runs.size >= MAX_RUNS) {
    const all = [...runs.values()]; // Map keeps insertion order = oldest first
    runs.delete((all.find((r) => r.status === 'done') ?? all[0]).id);
  }
  const id = crypto.randomUUID();
  runs.set(id, { id, persona, storeId, status: 'running', events: [], createdAt: now(), subs: new Set(), controller: new AbortController() });
  return { id };
}

export function appendEvent(id: string, e: RunEvent): void {
  const run = state().runs.get(id);
  if (!run) return;
  run.events.push(e);
  if (e.type === 'done') run.status = 'done';
  const index = run.events.length - 1;
  for (const fn of [...run.subs]) {
    try {
      fn(e, index);
    } catch {
      // a broken subscriber must not reach the orchestrator via emit
    }
  }
}

export const getEvents = (id: string, from = 0): RunEvent[] => getRun(id)?.events.slice(Math.max(0, from)) ?? [];

export function subscribe(id: string, fn: Listener): () => void {
  const run = state().runs.get(id);
  run?.subs.add(fn);
  return () => void run?.subs.delete(fn);
}

export const subscriberCount = (id: string): number => state().runs.get(id)?.subs.size ?? 0;

export function getRun(id: string): { id: string; persona: PersonaId; storeId: AnyStoreId; status: 'running' | 'done'; events: RunEvent[] } | undefined {
  purge();
  const r = state().runs.get(id);
  return r && { id: r.id, persona: r.persona, storeId: r.storeId, status: r.status, events: r.events };
}

// The controller is kept out of getRun() so snapshots stay serialisable.
export const getSignal = (id: string): AbortSignal | undefined => state().runs.get(id)?.controller.signal;

/** 'unknown' (404) | 'not-running' (409) | 'ok' (aborted the in-flight wait). */
export function stopRun(id: string): 'unknown' | 'not-running' | 'ok' {
  const run = state().runs.get(id);
  if (!run) return 'unknown';
  if (run.status !== 'running') return 'not-running';
  run.controller.abort();
  return 'ok';
}
