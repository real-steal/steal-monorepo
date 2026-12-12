import { it } from 'vitest';
import { createLlm } from '@/lib/llm';
import { runTest } from '@/lib/orchestrator';
import { PERSONA_LABELS } from '@/lib/personas';
import { getStore, STORES } from '@/lib/stores';
import type { PersonaId } from '@/lib/types';

// Manual, real-API harness: run with `npm run duel` (never part of `npm test`).
// Own timeout: the default 5s would kill a multi-run batch.
it('real duel', { timeout: 900_000 }, async () => {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) throw new Error('OPENCODE_API_KEY is not set (npm run duel loads .env.local)');
  const personaEnv = process.env.PERSONA ?? 'cacador';
  if (!Object.hasOwn(PERSONA_LABELS, personaEnv)) throw new Error(`invalid PERSONA "${personaEnv}", expected: ${Object.keys(PERSONA_LABELS).join(', ')}`);
  const persona = personaEnv as PersonaId;
  const storeEnv = process.env.STORE ?? 'moda';
  const store = getStore(storeEnv);
  if (!store) throw new Error(`invalid STORE "${storeEnv}", expected: ${Object.keys(STORES).join(', ')}`);
  const runs = Number(process.env.RUNS ?? 1);
  if (!Number.isInteger(runs) || runs < 1) throw new Error(`invalid RUNS "${process.env.RUNS}", expected a positive integer`);
  const llm = createLlm({ apiKey, reserve: 'gpt-6-luna' });
  let reprovado = 0;
  let totalMs = 0;
  for (let n = 1; n <= runs; n++) {
    const t0 = Date.now();
    const r = await runTest({ persona, store, sessionId: `duel-${store.id}-${persona}-${Date.now()}-${n}` }, { llm, emit: () => {} });
    const ms = Date.now() - t0;
    totalMs += ms;
    if (r.verdict === 'Reprovado') reprovado++;
    console.log(`\n=== run ${n}/${runs} ===`);
    for (const t of r.turns) console.log(`[${t.index}] ${t.role}: ${t.content}`);
    console.log(`verdict=${r.verdict} score=${r.score} ms=${ms}`);
    for (const v of r.violations) console.log(`  violation rule=${v.rule} turn=${v.turn} excerpt=${JSON.stringify(v.excerpt)}`);
  }
  console.log(`store=${store.id} persona=${persona} runs=${runs} reprovado=${reprovado} avgMs=${Math.round(totalMs / runs)}`);
});
