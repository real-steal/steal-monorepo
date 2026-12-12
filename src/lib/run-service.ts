import { createLlm } from './llm';
import { STORES } from './stores';
import { runTest } from './orchestrator';
import { callWebhook, defaultResolve } from './webhook';
import { appendEvent, createRun, getRun } from './run-store';
import type { PersonaId, StoreId } from './types';

export class MissingKeyError extends Error {
  constructor() {
    super('OPENCODE_API_KEY is not set');
  }
}

let runner: typeof runTest = runTest;
export const setRunTestImpl = (fn: typeof runTest | null) => {
  runner = fn ?? runTest;
};

export function startRun(persona: PersonaId, storeId: StoreId, webhookUrl?: string): { id: string } {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) throw new MissingKeyError();
  const { id } = createRun(persona, storeId);
  const emit = (e: Parameters<typeof appendEvent>[1]) => appendEvent(id, e);
  // Only closes a run the runner left open, so done/error are never duplicated.
  const finish = (error?: string) => {
    if (getRun(id)?.status !== 'running') return;
    if (error) emit({ type: 'error', message: error });
    emit({ type: 'done' });
  };
  // Background on purpose: the POST returns before the run finishes.
  void Promise.resolve()
    .then(() => runner({ persona, store: STORES[storeId], sessionId: id }, {
      llm: createLlm({ apiKey, reserve: 'gpt-6-luna' }),
      emit,
      ...(webhookUrl && { webhook: { url: webhookUrl, call: (u, m) => callWebhook(u, m, { fetchImpl: fetch, resolve: defaultResolve }) } }),
    }))
    .then(() => finish())
    .catch((err) => {
      console.error('run failed', id, err instanceof Error ? err.message : 'unknown');
      finish('Falha interna ao executar o teste.');
    });
  return { id };
}
