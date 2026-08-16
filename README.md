# The Impossible Heist

An interactive Next.js prototype where every tactic changes the museum state, and the museum changes back.

## Run it

```powershell
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Happy Oyster via Reactor

The UI is fully playable with its local world-state engine today. To connect Happy Oyster's live world stream, add your Reactor API key as `REACTOR_API_KEY` in `.env.local`. The app exchanges that key server-side for a short-lived browser token; your permanent key is never exposed.
