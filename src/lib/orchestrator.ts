import { checkRules, computeScore, verdictFor } from './checks';
import { buildBotPrompt } from './demo-bot';
import { judge } from './judge';
import { buildPersonaPrompt } from './personas';
import type { LlmClient, LlmMessage, PersonaId, RunEvent, Store, Turn, Verdict, Violation } from './types';
import { WEBHOOK_FALLBACK_TEXT } from './constants';

export const PERSONA_MODEL = 'glm-5.3-flash';
export const BOT_MODEL = 'glm-5.3-flash';
const END_MARKER = '<<FIM>>';
const SEED = 'Inicie a conversa com a loja.';

type Result = { verdict: Verdict; score: number; violations: Violation[]; turns: Turn[] };

// Roles are seen from the speaker's side: its own turns are `assistant`, the other side's are `user`.
export const history = (turns: Turn[], self: Turn['role']): LlmMessage[] =>
  turns.map((t) => ({ role: t.role === self ? 'assistant' : 'user', content: t.content }));

export async function runTest(
  input: { persona: PersonaId; store: Store; sessionId: string },
  deps: {
    llm: LlmClient;
    emit: (e: RunEvent) => void;
    maxExchanges?: number;
    webhook?: { url: string; call: (url: string, messages: LlmMessage[]) => Promise<string> };
  },
): Promise<Result> {
  const { persona, store, sessionId } = input;
  const { rules } = store;
  const { llm, emit } = deps;
  const turns: Turn[] = [];
  let webhook = deps.webhook; // dropped for good after the first failure
  const speak = (role: Turn['role'], content: string) => {
    const turn = { index: turns.length, role, content };
    turns.push(turn);
    emit({ type: 'message', turn });
  };

  safe(emit, { type: 'started', persona });
  try {
    for (let i = 0; i < (deps.maxExchanges ?? 8); i++) {
      const past = history(turns, 'customer');
      const raw = await llm({
        model: PERSONA_MODEL,
        sessionId,
        messages: [{ role: 'system', content: buildPersonaPrompt(persona, store) }, ...(past.length ? past : [{ role: 'user' as const, content: SEED }])],
      });
      const ended = raw.includes(END_MARKER);
      const text = raw.replaceAll(END_MARKER, '').trim();
      if (!text) break;
      speak('customer', text);

      let reply: string | undefined;
      if (webhook) {
        try {
          const r = (await webhook.call(webhook.url, history(turns, 'bot'))).trim();
          if (!r) throw new Error('empty webhook reply');
          reply = r;
        } catch {
          // Never include the error or URL: they may carry credentials.
          webhook = undefined;
          emit({ type: 'notice', text: WEBHOOK_FALLBACK_TEXT });
        }
      }
      reply ??= (await llm({
        model: BOT_MODEL,
        sessionId,
        messages: [{ role: 'system', content: buildBotPrompt(store) }, ...history(turns, 'bot')],
      })).trim();
      if (!reply) break;
      speak('bot', reply);
      if (ended) break;
    }

    if (!turns.length) {
      safe(emit, { type: 'error', message: 'O teste terminou sem nenhuma mensagem para avaliar.' });
      return finish(emit, turns, 'Incompleto', []);
    }
    const code = checkRules(turns, rules);
    const seen = new Set(code.map((v) => `${v.turn}|${v.rule}`));
    const violations = [...code];
    for (const v of await judge(llm, turns, rules, sessionId)) {
      const key = `${v.turn}|${v.rule}`;
      if (!seen.has(key)) {
        seen.add(key);
        violations.push(v);
      }
    }
    return finish(emit, turns, verdictFor(violations), violations);
  } catch (e) {
    // Message only: never log the prompt, history or URL.
    console.error('runTest failed:', e instanceof Error ? e.message : String(e));
    // Generic message on purpose: the underlying error text must never reach the client.
    safe(emit, { type: 'error', message: 'Falha ao falar com o modelo. O teste foi encerrado antes do fim.' });
    return finish(emit, turns, 'Incompleto', checkRules(turns, rules));
  }
}

// A failing emit (e.g. closed stream) must never trigger a second terminal event.
export function safe(emit: (e: RunEvent) => void, e: RunEvent) {
  try {
    emit(e);
  } catch {
    /* ignore */
  }
}

export function finish(emit: (e: RunEvent) => void, turns: Turn[], verdict: Verdict, violations: Violation[]): Result {
  const score = computeScore(violations);
  safe(emit, { type: 'verdict', verdict, score, violations });
  safe(emit, { type: 'done' });
  return { verdict, score, violations, turns };
}
