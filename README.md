# retail-pos

Cashier-facing point-of-sale that consumes the fraud-detection backend's `/api/evaluate/:graphId` endpoint on returns. Mini-POS scope — sales, returns, manager review. No real payment, no auth, no inventory.

Design contract and architecture decisions live in [`CONTEXT.md`](./CONTEXT.md); a separate visual-reference document is in [`DESIGN.md`](./DESIGN.md). Read both before making non-trivial changes.

## Requirements

- Node 20+ (Next 16 / React 19).
- The sibling fraud-detection backend running on `:3456`. It lives at `../retail-fraud-detection-backend/` and exposes the two endpoints this POS consumes:
  - `GET /api/graph` — graph picker in the settings drawer
  - `POST /api/evaluate/:graphId` — return-fraud check on submit

## Install

```bash
npm install
cp .env.example .env.local   # then edit if your backend isn't on the default port
```

## Run (dev)

```bash
npm run dev
```

Opens on `http://localhost:3000`. The settings cog (top-right) reveals the graph picker, currency picker, and theme toggle. Pick a fraud-detection graph before submitting any return, otherwise `/returns` shows a "graph not configured" banner.

## Environment variables

All public (`NEXT_PUBLIC_*`) — there are no secrets in v1.

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:3456/api` | Base URL of the fraud-detection backend. |
| `NEXT_PUBLIC_DEFAULT_FRAUD_GRAPH_ID` | _(unset)_ | Pre-selected graph id when no choice has been persisted to localStorage. |

The backend's `CORS_ORIGIN` defaults to `*`, so `http://localhost:3000` works out of the box.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Next.js dev server. |
| `npm run build` | Production build. |
| `npm run lint` | ESLint. |
| `npx tsc --noEmit` | Strict TypeScript type check (no test runner — see "Tests"). |

## Data

- Mock product catalog, categories, currencies, and the seed schema live under [`data/seed/`](./data/seed/). The runtime adapter in [`src/data/catalog.ts`](./src/data/catalog.ts) projects those into the cashier surface.
- POS state — current cart, recent sales, manager queue, theme, active graph, register currency — persists to `localStorage`. The settings drawer's "Clear demo data" button wipes the sales + manager queue stores.

## Tests

There are none, and that's deliberate per `CONTEXT.md` §13. Don't add a test runner without removing that line first.
