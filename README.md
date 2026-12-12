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
- `/replay`: plays the recorded run, no API key needed.
- `POST /api/runs`: starts a run (`persona`, `storeId`, optional `webhookUrl`).
- `GET /api/runs/[id]`: run snapshot.
- `GET /api/runs/[id]/events`: SSE stream of run events.
- `GET /api/runs/[id]/export`: replay JSON of a finished run.

## Replay file

`replays/default.json` is played by `/replay`. To re-record: start a "Caçador" test on the moda store, wait for Reprovado, `GET /api/runs/<id>/export`, and save the body as `replays/default.json`. `npm test` validates the file.

## Architecture

- In-memory run store keeps events per run; max 2 active runs.
- The browser follows a run over SSE (`/api/runs/[id]/events`) and can reconnect with `?run=`.
- The orchestrator alternates persona and bot turns (max 8 exchanges).
- The judge combines code checks (discount, coupon) with an LLM judge; score starts at 100 and drops by severity.
- The bot is a built-in demo bot or a customer webhook, called through an SSRF guard (public https hosts only, resolved IP checked, no redirects).
- Reserve model retry on LLM failure; a second failure ends the run as Incompleto.

## Known limits

- Single process memory: runs are lost on restart and do not scale across instances.
- No authentication; `start` binds to 127.0.0.1 for that reason.
- The webhook SSRF guard checks the resolved IP before the request; a DNS rebinding window remains between the check and the connection.
