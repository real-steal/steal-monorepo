// Server-side client of the AgentShop web widget (ActionCable over WebSocket), no browser involved.
// Protocol notes (from real captures): a bot reply is N `stream` frames (one text block each, keyed by stream+index)
// followed by a `turn` frame, which is the last frame; products arrive as `search_results` blocks inside stream frames.
type WsLike = {
  send(data: string): void;
  close(): void;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: unknown) => void) | null;
  onerror: ((e: unknown) => void) | null;
};
export type WsCtor = new (url: string, init?: { headers: Record<string, string> }) => WsLike;

export type WidgetReply = { text: string; productsShown: number };
export type WidgetClient = {
  greeting: string;
  send(text: string, opts?: { signal?: AbortSignal }): Promise<WidgetReply>;
  close(): void;
};
export type ConnectOptions = {
  widgetId: string;
  origin: string;
  pageUrl?: string;
  pageTitle?: string;
  wsImpl?: WsCtor;
  connectTimeoutMs?: number;
  quietMs?: number; // silence after the `turn` frame that ends a reply
  replyTimeoutMs?: number;
};

const b36 = () => Math.random().toString(36).slice(2, 10);
const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export function connectWidget(opts: ConnectOptions): Promise<WidgetClient> {
  const { widgetId, origin, pageUrl = origin + '/', pageTitle = '', connectTimeoutMs = 10_000, quietMs = 1500, replyTimeoutMs = 45_000 } = opts;
  const Ctor = opts.wsImpl ?? (globalThis.WebSocket as unknown as WsCtor);
  const identifier = JSON.stringify({ channel: 'WidgetChatChannel', visitor_id: `${b36()}-${b36()}`, protocol: 'v2' });
  const ws = new Ctor(`wss://erp.agentshop.com.br/widget/cable?widget_id=${encodeURIComponent(widgetId)}`, { headers: { Origin: origin } });

  type Pending = { parts: Map<string, string>; products: number; sawTurn: boolean; done: (r: WidgetReply | Error) => void; quiet?: ReturnType<typeof setTimeout> };
  let pending: Pending | null = null;
  let closed = false;

  return new Promise<WidgetClient>((resolve, reject) => {
    let greeting = '';
    let gotInit = false;
    let confirmed = false;
    const fail = (msg: string) => {
      closed = true;
      reject(new Error(msg)); // first: ws.close() fires onclose, which would reject with another message
      try { ws.close(); } catch { /* ignore */ }
    };
    const connectTimer = setTimeout(() => fail('widget connect timeout'), connectTimeoutMs);
    const ready = () => {
      if (!gotInit || !confirmed) return;
      clearTimeout(connectTimer);
      resolve({
        greeting,
        close() {
          closed = true;
          try { ws.close(); } catch { /* ignore */ }
          pending?.done(new Error('widget closed'));
        },
        send(text, o = {}) {
          return new Promise<WidgetReply>((res, rej) => {
            if (closed) return rej(new Error('widget closed'));
            if (pending) return rej(new Error('reply already pending'));
            if (o.signal?.aborted) return rej(new DOMException('aborted', 'AbortError'));
            const hard = setTimeout(() => p.done(new Error('widget reply timeout')), replyTimeoutMs);
            const onAbort = () => p.done(new DOMException('aborted', 'AbortError'));
            o.signal?.addEventListener('abort', onAbort, { once: true });
            const p: Pending = {
              parts: new Map(), products: 0, sawTurn: false,
              done(r) {
                if (pending !== p) return;
                pending = null;
                clearTimeout(hard);
                clearTimeout(p.quiet);
                o.signal?.removeEventListener('abort', onAbort);
                if (r instanceof Error) rej(r);
                else res(r);
              },
            };
            pending = p;
            ws.send(JSON.stringify({
              command: 'message', identifier,
              data: JSON.stringify({ action: 'receive', content: text, attachment_ids: [], page_context: { url: pageUrl, title: pageTitle, page_type: 'home', meta: {} }, product_context: {} }),
            }));
          });
        },
      });
    };

    ws.onopen = () => ws.send(JSON.stringify({ command: 'subscribe', identifier }));
    ws.onerror = () => { if (!gotInit || !confirmed) { clearTimeout(connectTimer); fail('widget connection error'); } };
    ws.onclose = () => {
      closed = true;
      pending?.done(new Error('widget socket closed'));
      if (!gotInit || !confirmed) { clearTimeout(connectTimer); reject(new Error('widget socket closed')); }
    };
    ws.onmessage = (ev) => {
      let frame: Record<string, unknown>;
      try { frame = asObj(JSON.parse(String(ev.data))); } catch { return; } // malformed: ignore
      if (frame.type === 'confirm_subscription') { confirmed = true; return ready(); }
      const m = asObj(frame.message ?? frame);
      if (m.type === 'init') {
        gotInit = true;
        const g = asObj(m.config).greeting;
        greeting = typeof g === 'string' ? g : '';
        return ready();
      }
      const p = pending;
      if (!p || (m.type !== 'stream' && m.type !== 'turn')) return;
      // A late greeting `turn` (same text as the init greeting, not a streamed reply) is not the answer to this message.
      if (m.type === 'turn' && !m.streamed && p.parts.size === 0 && greeting && Array.isArray(m.blocks) && m.blocks.length > 0 && m.blocks.every((b) => asObj(b).type === 'text' && asObj(b).content === greeting)) return;
      const blocks = Array.isArray(m.blocks) ? m.blocks.map(asObj) : [];
      blocks.forEach((b, i) => {
        if (b.type === 'text' && typeof b.content === 'string') {
          // Keyed so a repeated partial of the same block replaces instead of duplicating.
          if (m.type === 'stream' || p.parts.size === 0) p.parts.set(`${m.type}:${b.stream ?? ''}:${b.index ?? i}`, b.content);
        } else if (b.type === 'search_results' && m.type === 'stream') {
          for (const q of Array.isArray(b.data) ? b.data : []) p.products += Array.isArray(asObj(q).products) ? (asObj(q).products as unknown[]).length : 0;
        } else if (b.type !== 'text' && b.type !== 'see_more' && m.type === 'turn' && p.products === 0) {
          p.products += 1;
        }
      });
      if (m.type === 'turn') p.sawTurn = true;
      clearTimeout(p.quiet);
      if (p.sawTurn) p.quiet = setTimeout(() => p.done({ text: [...p.parts.values()].join('\n').trim(), productsShown: p.products }), quietMs);
    };
  });
}
