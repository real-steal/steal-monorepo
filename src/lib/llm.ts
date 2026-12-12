import type { LlmClient } from './types';

export class LlmError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LlmError';
  }
}

const URL = 'https://opencode.ai/zen/go/v1/chat/completions';

export function createLlm(opts: { apiKey: string; fetchImpl?: typeof fetch; reserve: string; timeoutMs?: number }): LlmClient {
  const doFetch = opts.fetchImpl ?? fetch;

  async function call(model: string, req: Parameters<LlmClient>[0]): Promise<string> {
    const res = await doFetch(URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        'Content-Type': 'application/json',
        'x-opencode-session': req.sessionId,
      },
      body: JSON.stringify({ model, messages: req.messages }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const content = (await res.json())?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content === '') throw new Error('empty or malformed content');
    return content;
  }

  return async (req) => {
    try {
      return await call(req.model, req);
    } catch {
      if (req.model === opts.reserve) throw new LlmError(`LLM call failed (model ${req.model})`);
    }
    try {
      return await call(opts.reserve, req);
    } catch {
      // Message is built here, never from the underlying error, so the key cannot leak.
      throw new LlmError(`LLM call failed (models ${req.model}, ${opts.reserve})`);
    }
  };
}
