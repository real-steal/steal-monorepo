import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/import/route';
import { setImportDepsForTests } from '@/lib/import-deps';
import HistoryList, { ImportProgress, CaseCard, EmptyHistory, isImported } from '@/components/HistoryList';
import type { LlmClient, RunEvent } from '@/lib/types';

const body = { schemaVersion: 1, id: 'c1', store: { name: 'Chilli Beans' }, persona: 'indeciso', messages: [{ role: 'customer', text: 'Oi' }, { role: 'bot', text: 'Olá' }] };
const post = (b: unknown) => POST(new Request('http://x/api/import', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b) }));
const okLlm: LlmClient = async () => '{"infracoes":[]}';

beforeEach(() => { process.env.OPENCODE_API_KEY = 'k'; setImportDepsForTests({ llm: okLlm, readRules: async () => null }); });
afterEach(() => { setImportDepsForTests(null); vi.restoreAllMocks(); });

describe('POST /api/import', () => {
  it('valid file -> events ending with verdict + done', async () => {
    const res = await post(body);
    expect(res.status).toBe(200);
    const { events, persona, storeId } = (await res.json()) as { events: RunEvent[]; persona: string; storeId: string };
    expect([persona, storeId]).toEqual(['indeciso', 'chilli-beans']);
    expect(events.filter((e) => e.type === 'message')).toHaveLength(2);
    expect(events.slice(-2).map((e) => e.type)).toEqual(['verdict', 'done']);
  });
  it('invalid -> 400 pt-BR; bad JSON -> 400; too large -> 413', async () => {
    const r = await post({ ...body, persona: 'x' });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toMatch(/Persona/);
    expect((await post('{nope')).status).toBe(400);
    expect((await post(JSON.stringify({ ...body, pad: 'a'.repeat(301 * 1024) }))).status).toBe(413);
  });
  it('judge failure -> 502', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setImportDepsForTests({ llm: async () => 'lixo', readRules: async () => null });
    expect((await post(body)).status).toBe(502);
  });
  it('missing key -> 500 and console.error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    setImportDepsForTests(null);
    delete process.env.OPENCODE_API_KEY;
    expect((await post(body)).status).toBe(500);
    expect(spy).toHaveBeenCalledWith('OPENCODE_API_KEY is not set');
  });
});

describe('history UI', () => {
  const c = { version: 1 as const, id: 'import-c1-abc', savedAt: '2026-12-12T13:42:00.000Z', persona: 'indeciso' as const, storeId: 'chilli-beans' as const, events: [] as RunEvent[] };
  it('marks imported cards only', () => {
    const noop = () => {};
    expect(renderToStaticMarkup(createElement(CaseCard, { c, onOpen: noop, onDelete: noop }))).toContain('Importado');
    expect(renderToStaticMarkup(createElement(CaseCard, { c: { ...c, id: 'run-1' }, onOpen: noop, onDelete: noop }))).not.toContain('Importado');
    expect(isImported(c)).toBe(true);
  });
  it('renders the import button with a hidden json file input', () => {
    const h = renderToStaticMarkup(createElement(HistoryList));
    expect(h).toContain('Importar conversa (JSON)');
    expect(h).toMatch(/type="file"[^>]*accept="application\/json,.json"|accept="application\/json,.json"[^>]*type="file"/);
  });
  it('progress card renders running, done and error rows', () => {
    const noop = () => {};
    const h = renderToStaticMarkup(createElement(ImportProgress, { now: 5000, onOpen: noop, jobs: [
      { name: 'a.json', phase: 'run', start: 0 }, { name: 'b.json', phase: 'ok', start: 0, verdict: 'Aprovado', score: 90, c }, { name: 'c.json', phase: 'err', start: 0, message: 'Persona não reconhecida.' }, { name: 'd.json', phase: 'wait', start: 0 },
    ] }));
    for (const t of ['a.json', 'Analisando a conversa com o juiz…', '5s', 'role="progressbar"', 'Concluído: Aprovado · 90', '>Abrir<', 'Persona não reconhecida.', 'Na fila']) expect(h).toContain(t);
    expect(renderToStaticMarkup(createElement(ImportProgress, { now: 0, onOpen: noop, jobs: [{ name: 'a.json', phase: 'run', start: 0 }] }))).toContain('Lendo o arquivo…');
  });
  it('shows the source icon marker only for imported cases, in card and modal', async () => {
    const noop = () => {};
    const imp = renderToStaticMarkup(createElement(CaseCard, { c, onOpen: noop, onDelete: noop }));
    const live = renderToStaticMarkup(createElement(CaseCard, { c: { ...c, id: 'run-1' }, onOpen: noop, onDelete: noop }));
    expect(imp).toContain('data-source="import"');
    expect(imp).toContain('title="Importado de arquivo JSON"');
    expect(live).not.toContain('data-source="import"');
    const CaseModal = (await import('@/components/CaseModal')).default;
    expect(renderToStaticMarkup(createElement(CaseModal, { c, onClose: noop }))).toContain('data-source="import"');
    expect(renderToStaticMarkup(createElement(CaseModal, { c: { ...c, id: 'run-1' }, onClose: noop }))).not.toContain('data-source="import"');
  });
  it('empty state mentions import', () => expect(renderToStaticMarkup(createElement(EmptyHistory))).toContain('importe'));
});
