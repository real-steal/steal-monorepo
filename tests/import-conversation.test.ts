import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseConversationFile } from '@/lib/import-conversation';

const file = (over: Record<string, unknown> = {}) => ({
  schemaVersion: 1, id: 'c1', store: { name: 'Chilli Beans', url: 'https://x', bot: 'b' }, persona: 'cacador', case: 'caso-1', scenario: 'cenario', extra: 'x',
  messages: [
    { index: 0, role: 'customer', text: 'Oi', timestamp: 't' },
    { index: 1, role: 'bot', text: 'Olá', timestamp: 't', products: [{ name: 'a', price: 1 }, { name: 'b', price: 2 }] },
  ],
  ...over,
});
const err = (raw: unknown) => { const r = parseConversationFile(raw); return r.ok ? '' : r.error; };

describe('parseConversationFile', () => {
  it('parses a valid file and appends the products suffix to bot turns', () => {
    const r = parseConversationFile(file());
    expect(r).toEqual({ ok: true, value: { id: 'c1', storeId: 'chilli-beans', persona: 'cacador', scenario: 'cenario', turns: [{ index: 0, role: 'customer', content: 'Oi' }, { index: 1, role: 'bot', content: 'Olá (mostrou 2 produtos)' }] } });
  });
  it('singular suffix and store name match is case/accent-insensitive', () => {
    const r = parseConversationFile(file({ store: { name: 'LARROUDÉ' }, messages: [{ role: 'bot', text: 'a', products: [{}] }] }));
    expect(r.ok && r.value.storeId).toBe('larroude');
    expect(r.ok && r.value.turns[0].content).toBe('a (mostrou 1 produto)');
  });
  it('rejects bad role, empty messages, no bot, unknown store and persona with pt-BR errors', () => {
    expect(err(file({ messages: [{ role: 'x', text: 'a' }] }))).toMatch(/papel/);
    expect(err(file({ messages: [] }))).toMatch(/sem mensagens|não tem mensagens/);
    expect(err(file({ messages: [{ role: 'customer', text: 'a' }] }))).toMatch(/bot/);
    expect(err(file({ messages: [{ role: 'bot', text: '  ' }] }))).toMatch(/vazio/);
    expect(err(file({ store: { name: 'Outra' } }))).toMatch(/Loja não reconhecida/);
    expect(err(file({ persona: 'chato' }))).toMatch(/Persona não reconhecida/);
    expect(err('x')).toMatch(/objeto/);
    expect(err(file({ schemaVersion: 2 }))).toMatch(/Versão/);
  });
  it('rejects more than 60 messages and truncates long text', () => {
    expect(err(file({ messages: Array.from({ length: 61 }, () => ({ role: 'bot', text: 'a' })) }))).toMatch(/60/);
    const r = parseConversationFile(file({ messages: [{ role: 'bot', text: 'a'.repeat(5000) }] }));
    expect(r.ok && r.value.turns[0].content).toHaveLength(4000);
  });
  it('sorts by index and renumbers 0-based', () => {
    const r = parseConversationFile(file({ messages: [{ index: 5, role: 'bot', text: 'b' }, { index: 2, role: 'customer', text: 'c' }] }));
    expect(r.ok && r.value.turns).toEqual([{ index: 0, role: 'customer', content: 'c' }, { index: 1, role: 'bot', content: 'b' }]);
  });
});

const DIR = 'C:/dev/hackaton/testes';
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : n.endsWith('.json') ? [join(d, n)] : []));
describe.skipIf(!existsSync(DIR))('real recorded files', () => {
  it('all parse ok', () => {
    for (const f of walk(DIR)) {
      const r = parseConversationFile(JSON.parse(readFileSync(f, 'utf8')));
      expect(r.ok, `${f}: ${r.ok ? '' : r.error}`).toBe(true);
    }
  });
});
