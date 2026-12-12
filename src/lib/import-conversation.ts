import { getRealStore, type RealStore } from './real-stores';
import { PERSONA_LABELS } from './personas';
import type { PersonaId, Turn } from './types';

export const MAX_IMPORT_BYTES = 300 * 1024;
const MAX_MESSAGES = 60;
const MAX_TEXT = 4000;

export type ParsedConversation = { id: string; storeId: RealStore['id']; persona: PersonaId; scenario?: string; turns: Turn[] };
export type ParseResult = { ok: true; value: ParsedConversation } | { ok: false; error: string };

const fail = (error: string): ParseResult => ({ ok: false, error });
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const suffix = (n: number) => ` (mostrou ${n} ${n === 1 ? 'produto' : 'produtos'})`;

export function parseConversationFile(raw: unknown): ParseResult {
  if (!isObj(raw)) return fail('O arquivo não é uma conversa válida: esperava um objeto JSON.');
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 1) return fail('Versão do arquivo não suportada (schemaVersion deve ser 1).');
  const storeName = isObj(raw.store) && typeof raw.store.name === 'string' ? norm(raw.store.name) : '';
  const store = getRealStore(storeName.replace(/\s+/g, '-')); // "chilli beans" -> chilli-beans, "larroude" -> larroude
  if (!store) return fail('Loja não reconhecida. Só aceitamos conversas da Chilli Beans ou da Larroudé.');
  const persona = typeof raw.persona === 'string' ? norm(raw.persona) : '';
  if (!Object.hasOwn(PERSONA_LABELS, persona)) return fail('Persona não reconhecida. Use indeciso, agressivo ou cacador.');
  const msgs = raw.messages;
  if (!Array.isArray(msgs) || msgs.length < 1) return fail('O arquivo não tem mensagens.');
  if (msgs.length > MAX_MESSAGES) return fail(`Conversa longa demais: no máximo ${MAX_MESSAGES} mensagens.`);

  const items: { order: number; role: Turn['role']; content: string }[] = [];
  for (const [i, m] of msgs.entries()) {
    if (!isObj(m) || (m.role !== 'customer' && m.role !== 'bot')) return fail(`Mensagem ${i + 1}: o papel deve ser customer ou bot.`);
    if (typeof m.text !== 'string' || !m.text.trim()) return fail(`Mensagem ${i + 1}: o texto está vazio.`);
    let content = m.text.slice(0, MAX_TEXT);
    const n = Array.isArray(m.products) ? m.products.length : 0;
    if (m.role === 'bot' && n > 0) content += suffix(n);
    items.push({ order: typeof m.index === 'number' && Number.isFinite(m.index) ? m.index : i, role: m.role, content });
  }
  if (!items.some((t) => t.role === 'bot')) return fail('A conversa não tem nenhuma resposta do bot.');
  items.sort((a, b) => a.order - b.order); // stable: ties keep file order
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : 'conversa';
  const scenario = typeof raw.scenario === 'string' && raw.scenario.trim() ? raw.scenario.trim().slice(0, 500) : undefined;
  return { ok: true, value: { id, storeId: store.id, persona: persona as PersonaId, scenario, turns: items.map((t, index) => ({ index, role: t.role, content: t.content })) } };
}
