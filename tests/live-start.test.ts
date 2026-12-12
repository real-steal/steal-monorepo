import { describe, expect, it, vi } from 'vitest';
import { effectiveRun, planStart, postRun, startErrorMessage } from '@/lib/live-start';

describe('planStart', () => {
  it('reconnects on the first attempt when the URL has a run', () => expect(planStart({ runParam: 'abc', attempt: 0 })).toBe('reconnect'));
  it('posts without a run param', () => expect(planStart({ attempt: 0 })).toBe('post'));
  it('treats an empty run as absent', () => expect(planStart({ runParam: '', attempt: 0 })).toBe('post'));
  it('posts again on "Rodar de novo" even if the URL still has a run', () => expect(planStart({ runParam: 'abc', attempt: 1 })).toBe('post'));
});

describe('startErrorMessage', () => {
  it('maps known statuses to pt-BR', () => {
    expect(startErrorMessage(429, {})).toBe('Já há 2 testes em andamento. Aguarde um terminar e tente de novo.');
    expect(startErrorMessage(500, {})).toContain('Erro no servidor');
    expect(startErrorMessage(400, { error: 'invalid persona' })).toContain('Pedido inválido');
  });
  it('shows the server detail only for webhook 400s', () => {
    expect(startErrorMessage(400, { error: 'URL do webhook inválida' })).toBe('URL do webhook inválida');
  });
  it('falls back to a generic message', () => expect(startErrorMessage(418, {})).toBe('Não foi possível iniciar o teste. Tente de novo ou monte outro teste.'));
});

const reply = (status: number, body: unknown) => vi.fn(async () => ({ status, json: async () => body }) as Response) as unknown as typeof fetch;
const payload = { persona: 'cacador', storeId: 'moda' };

describe('postRun', () => {
  it('returns the id on 201 and posts JSON to /api/runs', async () => {
    const f = reply(201, { id: 'r1' });
    expect(await postRun(f, { ...payload, webhookUrl: 'https://x.dev/h' })).toEqual({ id: 'r1' });
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('/api/runs');
    expect(JSON.parse(init.body)).toEqual({ ...payload, webhookUrl: 'https://x.dev/h' });
  });
  it('maps 429 to the pt-BR message', async () => {
    expect(await postRun(reply(429, { error: 'Já há um teste em andamento nesta loja. Aguarde.' }), payload)).toEqual({ problem: 'Já há um teste em andamento nesta loja. Aguarde.' });
    expect(await postRun(reply(429, {}), payload)).toEqual({ problem: 'Já há 2 testes em andamento. Aguarde um terminar e tente de novo.' });
  });
  it('keeps the webhook detail on 400', async () => {
    expect(await postRun(reply(400, { error: 'URL do webhook muito longa' }), payload)).toEqual({ problem: 'URL do webhook muito longa' });
  });
  it.each([{}, { id: 5 }, { id: '' }])('is a generic error for a 201 without a string id: %j', async (body) => {
    expect(await postRun(reply(201, body), payload)).toEqual({ problem: 'Não foi possível iniciar o teste. Tente de novo ou monte outro teste.' });
  });
  it('is a generic error when fetch throws', async () => {
    expect(await postRun((async () => { throw new Error('net'); }) as unknown as typeof fetch, payload)).toEqual({ problem: 'Não foi possível iniciar o teste. Tente de novo ou monte outro teste.' });
  });
});

describe('effectiveRun', () => {
  it('prefers the prop', () => expect(effectiveRun('a', '?run=b')).toBe('a'));
  it('falls back to the URL', () => expect(effectiveRun(undefined, '?loja=moda&run=b')).toBe('b'));
  it('treats empty as absent', () => {
    expect(effectiveRun('', '?run=')).toBeUndefined();
    expect(effectiveRun(undefined, '')).toBeUndefined();
  });
});
