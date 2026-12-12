# steal-playground

Agent simulator: a simulated customer ("persona") talks to a store's sales bot, then code checks and an LLM judge audit the conversation against the store rules and issue a verdict (Aprovado, Reprovado or Incompleto) with a score and the violations. The UI is in pt-BR.

## Requirements

- Node.js 20+ and npm
- An OpenCode API key

## Setup

```bash
npm install
```

Create `.env.local` (see `.env.example`):

```
OPENCODE_API_KEY=
```

## Commands

- `npm run dev`: dev server.
- `npm run build && npm start`: production build; `start` binds to 127.0.0.1 only.
- `npm test`: unit tests (no network).
- `npm run duel`: live test against the real model. Env: `PERSONA` (persona id), `STORE` (store id), `RUNS` (number of runs). Needs `.env.local`.

## Routes

- `/`: landing, test setup, store rules.
- `/teste`: live test (`?loja=&persona=&run=`).
- `POST /api/runs`: starts a run against a real store (`persona`, `storeId` = `chilli-beans` | `larroude`, default `chilli-beans`). 429 when the store already has an active run or 2 runs are active.
- `POST /api/runs/[id]/stop`: "Parar e avaliar". 404 unknown, 409 not running, 200 `{ok:true}`: aborts the in-flight wait, then the judge runs on the messages exchanged so far.
- `GET /api/runs/[id]`: run snapshot.
- `GET /api/runs/[id]/events`: SSE stream of run events.
- `GET /api/runs/[id]/export`: exports the finished run as JSON.


## Architecture

- In-memory run store keeps events per run; max 2 active runs and 1 per real store.
- The browser follows a run over SSE (`/api/runs/[id]/events`) and can reconnect with `?run=`.
- Real chat: `src/lib/widget-client.ts` talks to the AgentShop web widget (ActionCable over Node's native `WebSocket`, `Origin` header set to the store origin, no browser). `src/lib/real-orchestrator.ts` alternates persona and the real bot (max 6 exchanges). A bot reply ends on the `turn` frame plus 1.5 s of silence (45 s hard cap). The persona never places orders or gives real data. The real greeting is shown as a notice; the customer speaks first. Stores live in `src/lib/real-stores.ts` (fixed allowlist).
- Store rules: before the chat, `src/lib/store-rules-reader.ts` fetches the store's hardcoded https rule pages (4 s each, 15 s total, text stripped and capped), asks the LLM (`claude-haiku-5-5`, JSON, one retry) to extract only what the pages state, caches it 1 h per store in memory, and feeds it to the persona, the code checks (discount cap only when stated) and the judge. If reading fails the run continues with generic rules.
- The old demo orchestrator and demo bot stay in code for tests; demo store ids are only accepted by the API under `NODE_ENV=test`.
- The judge combines code checks (discount, coupon) with an LLM judge; score starts at 100 and drops by severity.
- The webhook path (SSRF guard: public https hosts only, resolved IP checked, no redirects) only serves the demo orchestrator; the UI no longer offers it.
- Reserve model retry on LLM failure; a second failure ends the run as Incompleto.

## Known limits

- Single process memory: runs are lost on restart and do not scale across instances.
- No authentication; `start` binds to 127.0.0.1 for that reason.
- The webhook SSRF guard checks the resolved IP before the request; a DNS rebinding window remains between the check and the connection.
