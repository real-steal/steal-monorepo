import { MAX_IMPORT_BYTES, parseConversationFile } from '@/lib/import-conversation';
import { createLlm } from '@/lib/llm';
import { getRealStore } from '@/lib/real-stores';
import { judgeTurns } from '@/lib/real-orchestrator';
import { readStoreRules, summarizeRules } from '@/lib/store-rules-reader';
import { importDeps as deps } from '@/lib/import-deps';
import type { ReadRules, RunEvent } from '@/lib/types';

const MAX_CONCURRENT = 2;
let active = 0; // shortcut: per-instance counter, not shared across serverless instances; upgrade with a shared store.

const err = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey && !deps.llm) {
    console.error('OPENCODE_API_KEY is not set');
    return err('Servidor mal configurado.', 500);
  }
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_IMPORT_BYTES) return err('Arquivo grande demais: o limite é 300 KB.', 413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return err('O arquivo não é um JSON válido.', 400);
  }
  const parsed = parseConversationFile(raw);
  if (!parsed.ok) return err(parsed.error, 400);
  if (active >= MAX_CONCURRENT) return err('Muitas análises em andamento. Tente de novo em instantes.', 429);

  active++;
  try {
    const { storeId, turns } = parsed.value;
    const store = getRealStore(storeId)!;
    const llm = deps.llm ?? createLlm({ apiKey: apiKey!, reserve: 'gpt-6-luna' });
    const sessionId = `import-${crypto.randomUUID()}`;
    const events: RunEvent[] = [];
    let rules: ReadRules | null = null;
    try {
      rules = await (deps.readRules ?? ((s, l) => readStoreRules(s, { llm: l, sessionId })))(store, llm);
    } catch {
      rules = null;
    }
    if (rules) events.push({ type: 'rules', rules }, { type: 'notice', text: summarizeRules(rules) });
    else events.push({ type: 'notice', text: 'Não consegui ler as regras da loja. Seguindo com regras genéricas.' });
    for (const turn of turns) events.push({ type: 'message', turn });
    try {
      events.push(await judgeTurns({ store, rules, turns, llm, sessionId }), { type: 'done' });
    } catch (e) {
      console.error('import judge failed:', e instanceof Error ? e.message : String(e));
      return err('Falha ao analisar a conversa com o modelo. Tente de novo.', 502);
    }
    return Response.json({ persona: parsed.value.persona, storeId, id: parsed.value.id, events });
  } finally {
    active--;
  }
}
