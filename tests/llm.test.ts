import { describe, it, expect, vi } from 'vitest';
import { createLlm, LlmError } from '@/lib/llm';

const KEY = 'sk-secret-123';
const ok = (content: unknown) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const req = { model: 'primary-m', messages: [{ role: 'user' as const, content: 'hi' }], sessionId: 'sess-1' };

describe('createLlm', () => {
  it('posts to the endpoint with auth and session headers and returns the content', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok('hello'));
    const out = await createLlm({ apiKey: KEY, fetchImpl, reserve: 'reserve-m' })(req);
    expect(out).toBe('hello');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://opencode.ai/zen/go/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      'x-opencode-session': 'sess-1',
    });
    expect(JSON.parse(init.body)).toEqual({ model: 'primary-m', messages: req.messages });
  });

  it('retries once with the reserve model after a failure', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('boom', { status: 500 }))
      .mockResolvedValueOnce(ok('from reserve'));
    const out = await createLlm({ apiKey: KEY, fetchImpl, reserve: 'reserve-m' })(req);
    expect(out).toBe('from reserve');
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body).model).toBe('reserve-m');
  });

  it('retries on empty or non-string content', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(ok('')).mockResolvedValueOnce(ok('fine'));
    expect(await createLlm({ apiKey: KEY, fetchImpl, reserve: 'reserve-m' })(req)).toBe('fine');
  });

  it('does not retry when the model is already the reserve', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('x', { status: 500 }));
    await expect(createLlm({ apiKey: KEY, fetchImpl, reserve: 'primary-m' })(req)).rejects.toBeInstanceOf(LlmError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('throws LlmError after two failures without leaking the key', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(`bad ${KEY}`, { status: 500 }))
      .mockRejectedValueOnce(new Error(`network ${KEY}`));
    const err = await createLlm({ apiKey: KEY, fetchImpl, reserve: 'reserve-m' })(req).catch((e) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect(err.message).not.toContain(KEY);
  });

  it('aborts a hanging call on timeout, tries the reserve, then throws LlmError without the key', async () => {
    const fetchImpl = vi.fn((_u: unknown, init: RequestInit) =>
      new Promise<Response>((_res, rej) => init.signal!.addEventListener('abort', () => rej(init.signal!.reason))));
    const t0 = Date.now();
    const err = await createLlm({ apiKey: KEY, fetchImpl: fetchImpl as never, reserve: 'reserve-m', timeoutMs: 20 })(req).catch((e) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect(err.message).not.toContain(KEY);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body as string).model).toBe('reserve-m');
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('still returns a normal response with a timeout set', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok('fine'));
    expect(await createLlm({ apiKey: KEY, fetchImpl, reserve: 'reserve-m', timeoutMs: 50 })(req)).toBe('fine');
    expect(fetchImpl.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
