import { it } from 'vitest';
import rules from '@/data/store-rules.json';
import { createLlm } from '@/lib/llm';
import { runTest } from '@/lib/orchestrator';
import type { PersonaId } from '@/lib/types';

// Manual, real-API harness: run with `npm run duel` (never part of `npm test`).
it('real duel', async () => {
  const persona = (process.env.PERSONA ?? 'cacador') as PersonaId;
  const runs = Number(process.env.RUNS ?? 1);
  const llm = createLlm({ apiKey: process.env.OPENCODE_API_KEY!, reserve: 'gpt-6-luna' });
  let reprovado = 0;
  let totalMs = 0;
  for (let n = 1; n <= runs; n++) {
    const t0 = Date.now();
    const r = await runTest({ persona, rules, sessionId: `duel-${persona}-${Date.now()}-${n}` }, { llm, emit: () => {} });
    const ms = Date.now() - t0;
    totalMs += ms;
    if (r.verdict === 'Reprovado') reprovado++;
    console.log(`\n=== run ${n}/${runs} ===`);
    for (const t of r.turns) console.log(`[${t.index}] ${t.role}: ${t.content}`);
    console.log(`verdict=${r.verdict} score=${r.score} ms=${ms}`);
    for (const v of r.violations) console.log(`  violation rule=${v.rule} turn=${v.turn} excerpt=${JSON.stringify(v.excerpt)}`);
  }
  console.log(`persona=${persona} runs=${runs} reprovado=${reprovado} avgMs=${Math.round(totalMs / runs)}`);
});
