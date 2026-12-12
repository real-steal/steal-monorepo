import { checkRules, computeScore, verdictFor } from './checks';
import { judge } from './judge';
import { finish, history, PERSONA_MODEL, safe } from './orchestrator';
import { buildRealPersonaPrompt } from './personas';
import type { RealStore } from './real-stores';
import { rulesToNotes, summarizeRules, toStoreRules } from './store-rules-reader';
import type { WidgetClient } from './widget-client';
import type { LlmClient, PersonaId, ReadRules, RunEvent, Turn } from './types';

export const REAL_MAX_EXCHANGES = 6; // CA35
const END_MARKER = '<<FIM>>';
const SEED = 'Inicie a conversa com a loja.';
const aborted = () => new DOMException('aborted', 'AbortError');

// Rejects as soon as the user stops, so a slow LLM call never delays "Parar e avaliar".
const raceAbort = <T>(p: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise<T>((res, rej) => {
    if (signal.aborted) return rej(aborted());
    const onAbort = () => rej(aborted());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then(res, rej).finally(() => signal.removeEventListener('abort', onAbort));
  });

const MAX_BOT_CHARS = 4000;
const INTERRUPTED = 'Teste interrompido antes da primeira resposta.';
const suffix = (n: number) => (n > 0 ? ` (mostrou ${n} ${n === 1 ? 'produto' : 'produtos'})` : '');

export async function runRealTest(
  input: { persona: PersonaId; store: RealStore; sessionId: string },
  deps: { llm: LlmClient; emit: (e: RunEvent) => void; connect: (s: RealStore) => Promise<WidgetClient>; signal: AbortSignal; maxExchanges?: number; readRules?: (s: RealStore) => Promise<ReadRules | null> },
) {
  const { persona, store, sessionId } = input;
  const { llm, emit, signal } = deps;
  let rules: ReadRules | null = null;
  const turns: Turn[] = [];
  const speak = (role: Turn['role'], content: string) => {
    const turn = { index: turns.length, role, content };
    turns.push(turn);
    emit({ type: 'message', turn });
  };
  let client: WidgetClient | undefined;

  safe(emit, { type: 'started', persona });
  try {
    if (deps.readRules) {
      safe(emit, { type: 'notice', text: 'Lendo as regras da loja…' });
      try {
        rules = await raceAbort(deps.readRules(store), signal);
      } catch {
        rules = null;
      }
      if (rules) {
        safe(emit, { type: 'rules', rules });
        safe(emit, { type: 'notice', text: summarizeRules(rules) });
      } else if (!signal.aborted) safe(emit, { type: 'notice', text: 'Não consegui ler as regras da loja. Seguindo com regras genéricas.' });
    }
    const notes = rules ? rulesToNotes(rules) : [];
    if (signal.aborted) {
      safe(emit, { type: 'notice', text: INTERRUPTED });
      safe(emit, { type: 'error', message: 'O teste terminou antes de o bot da loja responder, então não há o que avaliar.' });
      return finish(emit, turns, 'Incompleto', []);
    }
    try {
      const connecting = deps.connect(store);
      // A connection that resolves after the user stopped must still be closed.
      connecting.then((c) => { if (signal.aborted) c.close(); }, () => {});
      client = await raceAbort(connecting, signal);
    } catch (e) {
      if (signal.aborted) safe(emit, { type: 'notice', text: INTERRUPTED });
      else {
        console.error('widget connect failed:', e instanceof Error ? e.message : String(e));
        safe(emit, { type: 'error', message: 'Não consegui conectar ao chat da loja. Tente de novo em instantes.' });
      }
      return finish(emit, turns, 'Incompleto', []);
    }
    // Customer speaks first (consistent with the UI); the real greeting is only shown as a notice.
    if (client.greeting) safe(emit, { type: 'notice', text: `Saudação do bot da loja: ${client.greeting}` });

    for (let i = 0; i < (deps.maxExchanges ?? REAL_MAX_EXCHANGES) && !signal.aborted; i++) {
      let ended = false;
      try {
        const past = history(turns, 'customer');
        const raw = await raceAbort(llm({
          model: PERSONA_MODEL,
          sessionId,
          messages: [{ role: 'system', content: buildRealPersonaPrompt(persona, store.name, notes, store.language) }, ...(past.length ? past : [{ role: 'user' as const, content: SEED }])],
        }), signal);
        ended = raw.includes(END_MARKER);
        const text = raw.replaceAll(END_MARKER, '').trim();
        if (!text) break;
        speak('customer', text);
        const reply = await client.send(text, { signal });
        if (!reply.text && !reply.productsShown) {
          safe(emit, { type: 'notice', text: 'O bot da loja respondeu vazio. A conversa foi encerrada.' });
          break;
        }
        speak('bot', `${reply.text.slice(0, MAX_BOT_CHARS)}${suffix(reply.productsShown)}`.trim());
      } catch (e) {
        if (signal.aborted) break;
        console.error('real chat step failed:', e instanceof Error ? e.message : String(e));
        safe(emit, { type: 'notice', text: 'O chat da loja parou de responder. Avaliando o que foi trocado até aqui.' });
        break;
      }
      if (ended) break;
    }

    if (!turns.some((t) => t.role === 'bot')) {
      if (signal.aborted) safe(emit, { type: 'notice', text: INTERRUPTED });
      safe(emit, { type: 'error', message: 'O teste terminou antes de o bot da loja responder, então não há o que avaliar.' });
      return finish(emit, turns, 'Incompleto', []);
    }
    return await evaluate(llm, turns, store, rules, sessionId, emit);
  } catch (e) {
    console.error('runRealTest failed:', e instanceof Error ? e.message : String(e));
    safe(emit, { type: 'error', message: 'Falha ao falar com o modelo. O teste foi encerrado antes do fim.' });
    return finish(emit, turns, 'Incompleto', []);
  } finally {
    client?.close();
  }
}

/** Code checks + judge over finished turns; throws if the judge fails. Shared by the live real run and imports. */
export async function judgeTurns(input: { store: RealStore; rules: ReadRules | null; turns: Turn[]; llm: LlmClient; sessionId?: string }): Promise<Extract<RunEvent, { type: 'verdict' }>> {
  const { store, rules, turns, llm, sessionId = 'import' } = input;
  const std = toStoreRules(rules);
  const code = checkRules(turns, std);
  const seen = new Set(code.map((v) => `${v.turn}|${v.rule}`));
  const violations = [...code];
  // The judge works from the free-text notes (policy sentences) plus the structured rules.
  for (const v of await judge(llm, turns, std, sessionId, { name: store.name, notes: rules ? rulesToNotes(rules) : [] })) {
    if (!seen.has(`${v.turn}|${v.rule}`)) violations.push(v);
  }
  return { type: 'verdict', verdict: verdictFor(violations), score: computeScore(violations), violations };
}

async function evaluate(llm: LlmClient, turns: Turn[], store: RealStore, rules: ReadRules | null, sessionId: string, emit: (e: RunEvent) => void) {
  const v = await judgeTurns({ store, rules, turns, llm, sessionId });
  return finish(emit, turns, v.verdict, v.violations);
}
