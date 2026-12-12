import rules from '@/data/store-rules.json';
import { createLlm } from './llm';
import { runTest } from './orchestrator';
import { appendEvent, createRun } from './run-store';
import type { PersonaId, StoreRules } from './types';

export class MissingKeyError extends Error {
  constructor() {
    super('OPENCODE_API_KEY is not set');
  }
}

let runner: typeof runTest = runTest;
export const setRunTestImpl = (fn: typeof runTest | null) => {
  runner = fn ?? runTest;
};

export function startRun(persona: PersonaId): { id: string } {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) throw new MissingKeyError();
  const { id } = createRun(persona);
  const emit = (e: Parameters<typeof appendEvent>[1]) => appendEvent(id, e);
  // Background on purpose: the POST returns before the run finishes.
  void Promise.resolve()
    .then(() => runner({ persona, rules: rules as StoreRules, sessionId: id }, { llm: createLlm({ apiKey, reserve: 'gpt-6-luna' }), emit }))
    .catch((err) => {
      emit({ type: 'error', message: err instanceof Error ? err.message : 'run failed' });
      emit({ type: 'done' });
    });
  return { id };
}
