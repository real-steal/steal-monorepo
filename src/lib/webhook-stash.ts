// The webhook URL may carry a token, so it travels from the setup form to /teste in sessionStorage, never in the query.
const KEY = 'steal:webhook';

export function stashWebhook(url: string): void {
  try {
    if (url.trim()) sessionStorage.setItem(KEY, url.trim());
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage blocked: the test just runs with the demo bot
  }
}

/** Read and clear. Only a run that is being started should call this. */
export function takeWebhook(): string | undefined {
  try {
    const url = sessionStorage.getItem(KEY) ?? undefined;
    sessionStorage.removeItem(KEY);
    return url?.trim() || undefined;
  } catch {
    return undefined;
  }
}
