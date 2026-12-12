export const NOT_FOUND = 'Teste não encontrado: o servidor pode ter sido reiniciado. Tente de novo ou monte outro teste.';
const START_ERRORS: Record<number, string> = {
  400: 'Pedido inválido. Escolha outra loja ou persona e tente de novo.',
  429: 'Já há 2 testes em andamento. Aguarde um terminar e tente de novo.',
  500: 'Erro no servidor. Tente de novo em instantes.',
};
const GENERIC = 'Não foi possível iniciar o teste. Tente de novo ou monte outro teste.';

/** Reconnect only on the first attempt with a non-empty `run`; "Rodar de novo" always posts. */
export const planStart = ({ runParam, attempt }: { runParam?: string; attempt: number }): 'reconnect' | 'post' =>
  attempt === 0 && runParam ? 'reconnect' : 'post';

/** Client only: `?run=` may be set by history.replaceState after the props were computed. */
export const effectiveRun = (runParam: string | undefined, search: string): string | undefined => runParam || new URLSearchParams(search).get('run') || undefined;

export function startErrorMessage(status: number, body: { error?: unknown }): string {
  if (status === 429 && typeof body.error === 'string' && body.error) return body.error;
  const detail = status === 400 && typeof body.error === 'string' && /webhook/i.test(body.error) ? body.error : undefined;
  return detail ?? START_ERRORS[status] ?? GENERIC;
}

/** POST /api/runs. Never throws: a failure comes back as a pt-BR problem text. */
export async function postRun(fetchImpl: typeof fetch, payload: { persona: string; storeId: string; webhookUrl?: string }): Promise<{ id: string } | { problem: string }> {
  try {
    const res = await fetchImpl('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (res.status === 201) {
      const body: { id?: unknown } = await res.json();
      return typeof body.id === 'string' && body.id ? { id: body.id } : { problem: GENERIC };
    }
    return { problem: startErrorMessage(res.status, await res.json().catch(() => ({}))) };
  } catch {
    return { problem: GENERIC };
  }
}
