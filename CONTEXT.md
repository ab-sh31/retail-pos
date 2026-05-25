# retail-pos — Project Context

> **For a new Claude Code session.** Open this folder in a fresh Claude session, hand it this file, and ask it to bootstrap against §11. Self-contained — no prior conversation needed.

---

## 1. Goal

Build a **Next.js + TypeScript** in-store **Point-of-Sale** (POS) app that lets a cashier ring up sales and process returns. Returns are gated by our existing fraud-detection backend: the POS sends the return payload to `POST /api/evaluate/:graphId`, receives a `{ action, reason, riskLevel }` verdict from the JDM decision graph, and the cashier acts on the verdict (process / call a manager / decline).

The fraud rules themselves are **not authored here** — they live in the JDM graph that's edited via the sibling rule-authoring app. The POS is a thin consumer: collect data, call the API, render the verdict.

> Why a separate POS app: the fraud-detection backend is the engine; the rule-authoring frontend is the analyst tool; the POS is the operator tool. Three distinct audiences, three distinct surfaces. Keeping them as siblings lets each evolve at its own pace without churn in the others.

---

## 2. Tech stack (locked in)

| Concern             | Choice                                                                       |
|---------------------|------------------------------------------------------------------------------|
| Framework           | **Next.js 14+ (App Router)**                                                 |
| Language            | TypeScript 5 (strict)                                                        |
| Styling             | Tailwind CSS 3 + CSS-variable themed (cashier-first design — see §15)        |
| Server state        | TanStack Query 5                                                             |
| HTTP                | **axios** wrapped in a typed client preserving the backend's error envelope  |
| Local UI state      | `useState` / `useReducer` (no Redux/Zustand for v1)                          |
| Auth                | None in v1 — single-station assumption (see §13)                             |
| Tests               | None until explicitly authorized (matches sibling repos)                     |
| Path aliases        | `@/components`, `@/hooks`, `@/api`, `@/utils`, `@/app`                       |

Next.js, not Vite: the cashier-screen surface benefits from server-rendered shell + per-route code-splitting that App Router gives essentially for free, and SSR keeps the first paint snappy on lower-end POS hardware.

---

## 3. v1 scope

**In scope (MVP):**

1. **Register / sales screen** (`/`) — cashier adds items to a cart (manual SKU + qty entry; an item catalog mock lives locally), sees a running subtotal/tax/total, takes "payment" (a stub button), and the sale is recorded into in-memory recent-sales history. No real payment processing.
2. **Return screen** (`/returns`) — cashier enters return details (customer id/email, items, optional original receipt, hasReceipt flag, refund amount). Optionally pulls from recent-sales history. On submit, the POS POSTs to `/api/evaluate/:graphId` and renders the verdict (`ALLOW` / `MANUAL_REVIEW` / `BLOCK`) with the `reason` from the graph and a clear next-step affordance.
3. **Manager review queue** (`/manager`) — list of `MANUAL_REVIEW`-flagged returns (in-memory). Manager approves or declines each one. Adds a "manager approved override" record to the return.
4. **Graph picker** (top-bar setting) — the POS targets a single fraud-detection graph at a time. The id is configurable via env var and overridable in a settings drawer that lists `/api/graph` results.

**Explicitly out of scope for v1:**

- Real payment processing (Stripe, terminals). The Pay button is a stub.
- Inventory levels, item catalog management. We seed a small mock catalog of ~10 SKUs.
- Persistence across page reloads. Sales + manager-review queue live in `localStorage` for convenience but get cleared on demand.
- Authentication / cashier identity. Single anonymous cashier. (See §13.)
- Multi-station / multi-store. Single station, no station id.
- Hardware integration (receipt printer, barcode scanner, cash drawer). Input is keyboard-only.
- Tests. Do not write Vitest / Playwright / anything until the user explicitly authorizes it.
- Deployment. Local dev only.

---

## 4. Architecture

```
                              Browser (cashier)
                                    │
                                    ▼
                        ┌──────────────────────────┐
                        │ Next.js App Router       │
                        │ / (sales/register)       │
                        │ /returns                 │
                        │ /manager                 │
                        └──────────────────────────┘
                                    │
                                    ▼
                        ┌──────────────────────────┐
                        │ TanStack Query hooks     │
                        │   useGraphList           │
                        │   useEvaluateReturn      │
                        └──────────────────────────┘
                                    │
                                    ▼
                        ┌──────────────────────────┐
                        │ src/api/client.ts        │
                        │   axios + BackendError   │
                        └──────────────────────────┘
                                    │   HTTP /api/*
                                    ▼
                ┌─────────────────────────────────┐
                │ retail-fraud-detection-backend  │
                │ http://localhost:3456/api       │
                │   POST /api/evaluate/:graphId   │
                │   GET  /api/graph (picker)      │
                └─────────────────────────────────┘
                                    │ runs the JDM graph
                                    ▼
                          { action, reason, riskLevel, trace? }
```

**Layering rules:**

- Pages (App Router route segments under `src/app/`) own layout + composition. They never call `fetch` / `axios` directly.
- Hooks under `src/hooks/` own server state. Every backend interaction goes through a TanStack Query hook backed by an `src/api/*` function.
- `src/api/client.ts` is the only module that knows the backend's URL and envelope. If the backend's error shape changes, only this file changes.
- Sales / cart state is purely client-side. It lives in a small reducer-based store (`src/stores/cart-store.tsx`) plus `localStorage` for convenience. No backend persistence in v1.

---

## 5. Folder layout (proposed)

```
retail-pos/
├── package.json
├── tsconfig.json
├── next.config.js
├── tailwind.config.js
├── postcss.config.js
├── .env.example
├── .env.local              # gitignored
├── .gitignore
├── src/
│   ├── app/
│   │   ├── layout.tsx       # root layout + providers (QueryClient, Theme, Toast)
│   │   ├── globals.css      # Tailwind + cashier design tokens
│   │   ├── page.tsx         # / (register / sales)
│   │   ├── returns/
│   │   │   └── page.tsx     # /returns
│   │   └── manager/
│   │       └── page.tsx     # /manager
│   ├── api/
│   │   ├── client.ts        # axios wrapper + BackendError
│   │   ├── graphs.ts        # listGraphs, evaluateGraph
│   │   └── types.ts         # GraphListItem, Verdict, BackendErrorEnvelope, ...
│   ├── hooks/
│   │   ├── use-graph-list.ts
│   │   ├── use-evaluate-return.ts
│   │   ├── use-target-graph.ts     # picks + persists the current fraud-graph id
│   │   └── use-theme.tsx
│   ├── components/
│   │   ├── Button.tsx
│   │   ├── NumberPad.tsx           # cashier-first big numeric pad
│   │   ├── Modal.tsx
│   │   ├── Toast.tsx
│   │   ├── VerdictPanel.tsx         # renders ALLOW / MANUAL_REVIEW / BLOCK
│   │   └── ItemRow.tsx
│   ├── features/
│   │   ├── sales/
│   │   │   ├── Cart.tsx
│   │   │   ├── CatalogPicker.tsx
│   │   │   └── PayButton.tsx
│   │   └── returns/
│   │       ├── ReturnForm.tsx
│   │       ├── ReceiptLookup.tsx
│   │       └── ManagerOverrideBanner.tsx
│   ├── stores/
│   │   ├── cart-store.tsx           # client-only reducer + localStorage sync
│   │   └── manager-queue-store.tsx
│   ├── data/
│   │   └── catalog.ts               # ~10 mock SKUs with price + name
│   └── utils/
│       └── format.ts                # money, date formatters
└── public/
    └── favicon.svg
```

The two "feature folders" (`sales/`, `returns/`) keep page-specific subcomponents near their use sites. Truly shared primitives live in `components/`.

---

## 6. Backend API the POS consumes

The backend at `/Users/parthgadhiya/Projects/retail-fraud-detection-backend/` runs on port **3456**. Full API reference: `../retail-fraud-detection-backend/docs/API.md`. The POS only touches two endpoints.

### Base URL

`http://localhost:3456/api` (configurable via `NEXT_PUBLIC_BACKEND_URL`)

### Endpoints used

| Method | Path                        | Purpose                                                                     |
|--------|-----------------------------|-----------------------------------------------------------------------------|
| GET    | `/graph`                    | List available fraud-detection graphs — used by the settings graph picker. |
| POST   | `/evaluate/:graphId`        | Evaluate a return payload — body `{ input }` → `{ result, trace? }`        |

### Request/response types (mirror in `src/api/types.ts`)

```ts
interface GraphListItem {
  id: string;
  name: string;
  updatedAt: string;
  nodeCount: number;
}

// The POS-side shape of a return payload — what the cashier collects.
// The keys must match the input fields the *chosen* fraud-detection graph expects.
// For the seeded `return-fraud-v1` that means: customerId, email, returnValue,
// hasReceipt, productSku (+ items[] for richer graphs).
interface ReturnPayload {
  customerId: string;
  email: string;
  returnValue: number;
  hasReceipt: boolean;
  productSku: string;
  items?: Array<{ sku: string; qty: number; unitPrice: number }>;
  originalReceiptId?: string;
  evaluationDate?: string; // ISO; defaults to "now" on the server side
}

// Whatever the graph emits via its Output node. Verdict semantics live in the
// graph itself, but every fraud-detection graph in this project converges on
// these three fields by convention.
interface Verdict {
  action: 'ALLOW' | 'MANUAL_REVIEW' | 'BLOCK' | 'FLAG';
  reason: string;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  [extra: string]: unknown; // graphs may emit additional fields (e.g. returnRate)
}

interface EvaluateResponse {
  result: Verdict;
  trace?: Record<string, unknown>; // Zen's per-node trace if ?trace=1
}
```

### Error envelope (every non-2xx)

```ts
interface BackendErrorEnvelope {
  status: number;
  name:
    | 'INPUT_VALIDATION_ERROR'   // 400
    | 'NOT_FOUND_ERROR'          // 404 — graph id doesn't exist
    | 'GRAPH_EVALUATION_ERROR'   // 422 — Zen failed mid-graph
    | 'INTERNAL_SERVER_ERROR';   // 500
  message: string;
  cause?:
    | Array<{ message: string; path: (string | number)[]; type?: string }>     // 400 (Joi)
    | { message: string; nodeId?: string; nodeKind?: string; source?: string }; // 422 (Zen)
}
```

- `INPUT_VALIDATION_ERROR (400)`: the request body shape is invalid. The POS form should catch most of these client-side; treat a 400 here as a bug to surface in a toast.
- `NOT_FOUND_ERROR (404)`: the configured `graphId` doesn't exist. Surface as "Fraud-detection graph not configured" with a link to the graph picker.
- `GRAPH_EVALUATION_ERROR (422)`: Zen threw mid-execution (e.g. a Function node crashed, a Decision Table got an unmatched input with no default). Treat as a soft failure → manager review. Log the `cause.nodeId` so the analyst can debug.
- `INTERNAL_SERVER_ERROR (500)` / network: treat as a soft failure → manager review. Cashiers shouldn't be blocked by a flaky backend.

The `BackendError` class in `src/api/client.ts` should preserve all four fields so React components can pattern-match on `error.name`.

### Notes on graphs

The POS doesn't care which graph it's calling — it cares that the graph emits an object matching `Verdict`. The rule-authoring app convention is that every fraud-detection graph's Output node emits at least `{ action, reason, riskLevel }`. If the analyst publishes a graph that breaks this convention, the POS will degrade gracefully (`action` undefined → manager review).

---

## 7. Domain model (POS-side)

The POS has its own small domain, independent of the backend's storage.

```ts
// A line on the cart or on a return.
interface CartLine {
  sku: string;
  name: string;        // resolved from data/catalog.ts at add-time
  qty: number;
  unitPrice: number;   // resolved from catalog at add-time
}

// A completed sale.
interface Sale {
  id: string;          // uuid generated client-side
  lines: CartLine[];
  subtotal: number;
  tax: number;
  total: number;
  paidAt: string;      // ISO
  customerId?: string; // optional — capture if cashier provides
}

// A return in flight or completed.
interface Return {
  id: string;          // uuid
  customerId: string;
  customerEmail: string;
  lines: CartLine[];
  refundAmount: number;
  hasReceipt: boolean;
  originalReceiptId?: string;
  submittedAt: string; // ISO
  verdict: Verdict | null;            // null while pending
  managerOverride?: 'APPROVE' | 'DECLINE';
  finalStatus: 'PROCESSED' | 'DECLINED' | 'PENDING_REVIEW';
}
```

State lives in two stores:

- `cart-store` — the current cart + recent completed sales (last ~20).
- `manager-queue-store` — returns flagged `MANUAL_REVIEW`, awaiting an override.

Both stores reduce locally and sync to `localStorage` on every change. On hard reload, they rehydrate from `localStorage`. There's a "Clear all" button in settings for demo resets.

---

## 8. Screens (v1)

### `/` — Register / Sales

- **Left pane**: catalog browser. Big grid of SKU buttons (10 mock items), each shows name + price. Tap to add a line to the cart.
- **Right pane**: cart. Shows lines, qty pickers, line totals. Subtotal / Tax / Total at the bottom. Big black "Pay" pill (stub: opens a modal asking "cash / card", clicking either records the sale and clears the cart). Toast on success.
- **Top bar**: register switcher (no-op stub), current cashier label ("Cashier 1"), settings cog (opens the graph picker + theme toggle).

### `/returns` — Return entry

- **Left pane**: return form.
  - Customer block (id, email).
  - Items block (manual entry or "Pull from recent sale" link that lists the last 20 sales).
  - Refund-amount field (auto-calculated from items, editable).
  - "Has original receipt?" toggle; if on, receipt-id field appears.
- **Right pane**: action panel.
  - Before submit: shows what'll be POSTed (the JSON preview, collapsible).
  - On submit: shows the verdict (`<VerdictPanel>` — see §15 for visual treatment). Color-coded big card with action, reason, and recommended next step.
- **Footer**: large action pill — disabled until form is valid; reads "Submit return for fraud check" → "Evaluating…" → result-driven action ("Process return" / "Send to manager" / "Decline and log").

### `/manager` — Review queue

- Table of `MANUAL_REVIEW` returns. Each row: timestamp, customer, refund amount, graph reason, view trace, approve / decline buttons.
- Approve writes a manager-override record on the return → status becomes `PROCESSED`.
- Decline → status becomes `DECLINED`.
- Empty state when the queue is empty.

### Settings drawer (cog on top bar)

- Graph picker (list from `GET /api/graph`, radio buttons).
- Theme toggle (light / dark).
- Backend URL display (readonly).
- "Clear demo data" button (wipes both stores).

---

## 9. Environment variables

`.env.example`:

```dotenv
NEXT_PUBLIC_BACKEND_URL=http://localhost:3456/api
NEXT_PUBLIC_DEFAULT_FRAUD_GRAPH_ID=return-fraud-v1
```

Next.js exposes `NEXT_PUBLIC_*` to the browser. Do NOT put secrets in here — there are no secrets in v1.

The backend's `CORS_ORIGIN` defaults to `*`, so the POS dev origin (`http://localhost:3000`) works out of the box.

---

## 10. Error UX

- **422 GRAPH_EVALUATION_ERROR** → soft-fail to manager review. The cashier sees a card: "Couldn't auto-verify — sending to manager." Log `cause.nodeId` to console so an analyst can debug the graph in the rule-authoring app.
- **404 NOT_FOUND_ERROR** (graph id misconfigured) → surface a banner: "Fraud-detection graph not configured" with a "Pick a graph" link to the settings drawer.
- **400 INPUT_VALIDATION_ERROR** → treat as a bug; surface in a toast with details.
- **500 / network failure** → soft-fail to manager review. Same UX as 422.
- TanStack Query: disable automatic retry on 4xx (`retry: (count, err) => err.status >= 500 && count < 2`).

The principle: **don't block the cashier**. Every error path should give them a clear next action.

---

## 11. First-session plan for Claude (the new session)

Execute in order. Each step is small and verifiable.

1. **Scaffold the project**
   - `npx create-next-app@latest . --typescript --tailwind --app --eslint --no-src-dir=false --import-alias "@/*"` in this directory.
   - Install: `axios @tanstack/react-query`.
   - Configure path aliases in `tsconfig.json` (the create-next-app default `@/*` is fine).
   - Add `.env.example` (§9).
   - Add a `.gitignore` if create-next-app didn't already.

2. **App shell**
   - `src/app/layout.tsx`: root layout + `Providers` (QueryClient, Theme, Toast).
   - `src/app/globals.css`: Tailwind directives + CSS-variable theme tokens (cashier-first — see §15).
   - Top bar: cashier label + register switcher stub + settings cog → drawer.
   - Tabbed nav: Sales · Returns · Manager.

3. **API client + types**
   - `src/api/types.ts` — types from §6.
   - `src/api/client.ts` — `axios` instance, `BackendError` class.
   - `src/api/graphs.ts` — `listGraphs`, `evaluateGraph(graphId, payload)`.

4. **Query hooks**
   - `src/hooks/use-graph-list.ts`, `use-evaluate-return.ts`, `use-target-graph.ts` (reads from `localStorage` or env default).

5. **Stores**
   - `src/stores/cart-store.tsx` — context + reducer + `localStorage` sync.
   - `src/stores/manager-queue-store.tsx` — same shape, different domain.
   - `src/data/catalog.ts` — 10 mock SKUs with `{ sku, name, price }`.

6. **Sales screen** (`/`)
   - Catalog grid (left).
   - Cart (right) — `Cart.tsx` + line components.
   - Pay button stub → modal → records sale.

7. **Return screen** (`/returns`)
   - Return form.
   - "Pull from recent sale" affordance.
   - JSON preview pane.
   - On submit → `useEvaluateReturn` → `<VerdictPanel>` renders the result.
   - Decision routing: `ALLOW` records as PROCESSED; `MANUAL_REVIEW` queues for `/manager`; `BLOCK` records as DECLINED.

8. **Manager screen** (`/manager`)
   - Table of `MANUAL_REVIEW` returns.
   - Approve / Decline buttons mutate the queue store.

9. **Settings drawer**
   - Graph picker (calls `listGraphs`).
   - Theme toggle.
   - "Clear demo data".

10. **Smoke test** — run the §14 happy-path end-to-end against the backend. Don't claim done until every step passes in a real browser.

11. **Docs** — write a short `README.md` (install / run, backend dependency, env vars).

> **Important:** Do not write tests of any kind (Vitest / Playwright / etc.) until explicitly authorized.

---

## 12. Things to deliberately not do in v1

- Don't add a state-management library beyond context + reducer + TanStack Query.
- Don't add a form library (react-hook-form / Formik). Two forms total — `useState` is enough.
- Don't add a UI component kit (Material UI, Chakra, shadcn). Tailwind + small custom components keep the bundle tight and the design POS-tuned.
- Don't add authentication. There's no notion of cashier identity in v1.
- Don't persist anything server-side. The backend isn't a POS backend — only an evaluation engine.
- Don't try to align the JSON shape sent to `/api/evaluate` with the entire return record. Send only the fields the *target* fraud-detection graph reads. The graph's input-node schema field documents what those are.
- Don't reach into the rule-authoring frontend or backend repos for anything other than reading. They're siblings, not dependencies.

---

## 13. Resolved decisions (snapshot from planning)

- **Repo location**: sibling dir at `/Users/parthgadhiya/Projects/retail-pos`.
- **Framework**: Next.js App Router (not Vite — see §2 rationale).
- **Design**: cashier-first, dense, kiosk-friendly. **Not** the Miro pastel system used by the rule-authoring frontend. See §15 for the design contract.
- **Scope**: returns + sales (mini-POS). No real payment, no auth, no inventory.
- **HTTP**: axios, matching the rule-authoring frontend.
- **No tests in v1** (same standing constraint as both sibling repos).

---

## 14. Smoke test plan (what "done" looks like for MVP)

With the backend running on `:3456`, the POS dev server on `:3000`, and at least one fraud-detection graph saved on the backend:

1. Open `/`. Catalog grid renders. Add 3 items to the cart. Subtotal updates. Press Pay → cash → sale recorded → cart clears → toast.
2. Open settings cog → "Pick a graph" → select `return-fraud-v1` (the seeded one) → close drawer.
3. Open `/returns`. Enter customer + items + has-receipt. Submit.
4. Verdict card renders within ~500ms. For a "clean" customer payload → `ALLOW` (green). Action button reads "Process return".
5. Submit a high-risk customer payload (`returnValue: 900, hasReceipt: false` etc.) → `MANUAL_REVIEW` (yellow) or `BLOCK` (red).
6. A `MANUAL_REVIEW` return appears on `/manager`. Approve it → moves to processed.
7. Hard-refresh the page. Sales history + manager queue rehydrate from `localStorage`.

If steps 1–7 work end-to-end, MVP is done.

---

## 15. Design — cashier-first contract (separate from the rule-authoring app's Miro system)

This is a register screen, not a marketing page. The design is deliberately the opposite of the rule-authoring frontend's pastel palette.

### Principles

- **High density**. Many lines on screen, small but legible padding.
- **Big tap targets** for the actions cashiers hit constantly (Pay, Add to cart, Submit return) — minimum 56px tall on those.
- **Two-colour fluency**: monochrome surface (white in light, near-black in dark) with **one** accent (action blue) for primary CTAs. No yellow / coral / teal pastels — those imply a marketing surface.
- **Status colour only for verdicts**: green for `ALLOW`, amber for `MANUAL_REVIEW`, red for `BLOCK`. Used on the verdict card and the corresponding action pill only. Never elsewhere.
- **Numerals are kingmakers**. Money displayed in tabular-numbers monospace at 1.5× the surrounding text size on totals, even bigger on the verdict card's risk indicator.
- **Sharp corners on data tables and registers**; soft only on the verdict card (it's the brand moment).
- **No shadows on chrome**. Hairline borders only. Shadows are reserved for the verdict card (level e3) and modals (level e4).
- **Dark theme is first-class**. Many POS stations are dim, and cashiers run shifts. Build both at the same time.

### Tokens (target — fill in concrete hex when scaffolding `globals.css`)

| Token                    | Light          | Dark          | Use                                               |
|--------------------------|----------------|---------------|---------------------------------------------------|
| `--surface`              | `#ffffff`      | `#0a0a0c`     | page background                                   |
| `--surface-soft`         | `#f4f4f5`      | `#15151a`     | sidebars, panel tops                              |
| `--surface-strong`       | `#e4e4e7`      | `#1f1f25`     | table headers, register-button rests              |
| `--ink`                  | `#111113`      | `#f4f4f5`     | primary text, prices                              |
| `--ink-soft`             | `#52525b`      | `#a1a1aa`     | labels, helper text                               |
| `--ink-muted`            | `#71717a`      | `#71717a`     | placeholders                                      |
| `--hairline`             | `#e4e4e7`      | `#27272a`     | dividers, borders                                 |
| `--accent`               | `#2563eb`      | `#3b82f6`     | primary action — Pay, Submit return               |
| `--accent-press`         | `#1d4ed8`      | `#2563eb`     | pressed state                                     |
| `--verdict-ok`           | `#15803d`      | `#22c55e`     | ALLOW                                             |
| `--verdict-review`       | `#b45309`      | `#f59e0b`     | MANUAL_REVIEW                                     |
| `--verdict-block`        | `#b91c1c`      | `#ef4444`     | BLOCK                                             |

### Component contract (write these primitives first)

- `Button` — variants: `primary` (accent), `subtle` (ghost), `destructive` (red outline), `verdict-{ok,review,block}` (status-colored). Sizes: `sm` 36, `md` 48, `lg` 56 (the "big register CTA" size).
- `NumberPad` — 3×4 grid of digit buttons for tablet/touch quantity entry. Each tile ≥56px.
- `MoneyDisplay` — tabular-numbers, two-decimal, currency prefix; `xl` size used on totals.
- `VerdictPanel` — large rounded card. Background = `--verdict-*` at 8% opacity, border at full opacity, big action label, secondary reason text, optional `riskLevel` chip. Footer pill in the matching `Button` variant.

### Responsive

Cashier hardware is typically 1024×768 or 1280×800. Optimize for that. Below `md` (768px) collapse the two-pane layouts to stacked. Above `lg` (1280px) cap content at 1440px with generous gutters.

---

## 16. Reference — the sibling repos

### `/Users/parthgadhiya/Projects/retail-fraud-detection-backend/`

The fraud-detection engine. Runs on **port 3456**. Stores graphs, exposes the evaluate endpoint. The POS only consumes its API; it never modifies graphs.

Files worth skimming before coding:

- `CONTEXT.md` — backend's overall context.
- `docs/API.md` — authoritative endpoint reference. **Required reading** before touching `src/api/`.
- `docs/ARCHITECTURE.md` — backend's design and error model.
- `data/graphs/return-fraud-v1.json` — the real fraud-detection graph the seeded backend serves. Its Output node defines the verdict shape we consume.

### `/Users/parthgadhiya/Projects/retail-fraud-detection-frontend/`

The rule-authoring app. Where analysts build the JDM graphs that decide verdicts. **The POS does not depend on this repo.** It only needs to know:

- New graphs created in that app are saved to the backend → discoverable via `GET /api/graph` → available to the POS's graph picker.
- The Output-node convention (`{ action, reason, riskLevel }`) is enforced **by analysts**, not by the backend. If a published graph breaks the convention, the POS will degrade to "MANUAL_REVIEW" gracefully.

Files worth skimming for context:

- `CONTEXT.md` — frontend's context.
- `docs/jdm-nodes.md` — a comprehensive primer on JDM node kinds + how graphs are built. **Read this if you're confused about why the backend's evaluate response has the fields it has.**
- `data/seeders/graph/` — seeded example graphs (`serial-returners.json`, `velocity-spikes.json`) that the POS could be pointed at as alternative fraud rules.

### Standing constraints inherited from both siblings

- **No tests until explicitly authorized.** Same constraint as both siblings. This isn't a "we'll add tests later" — it's a deliberate scope decision.
- **Same TypeScript strictness.** Don't loosen `tsconfig` to silence errors.
- **Same structured-error philosophy.** Surface the backend's `name` + `message` faithfully in any error UI.
- **HTTP via axios.** A standing project-wide preference (saved as Claude memory).

---

## 17. Resolved gotchas (read before debugging — inherited from sibling repos)

These bit the rule-authoring frontend during its build. The POS will encounter the second one for sure; the others are background knowledge.

- **Don't `@import` after `@tailwind` directives.** PostCSS silently drops it. If you need to side-effect-load a third-party CSS file, do it from `src/app/layout.tsx` or wherever — never via `@import` in `globals.css` after the `@tailwind` block.
- **POST `/api/graph` returns a partial record.** Not relevant to the POS (we don't create graphs here) but worth knowing if you ever extend the API surface.
- **Zen `expressionNode` rows don't see each other.** Not relevant to the POS directly (we don't author graphs here) — but if the POS receives a verdict with unexpected fields missing, this is the most common reason an analyst's graph is broken. Point them at the rule-authoring app's `docs/jdm-nodes.md` §7.
- **Backend's evaluate response wraps the verdict in `result`.** `{ result: { action, reason, ... } }`, not `{ action, reason, ... }` directly. Easy to miss.
- **The backend requires `input` to be an object** (`{ input: { ... } }`). Arrays / primitives are rejected with `INPUT_VALIDATION_ERROR`.

---

**End of context.** Hand this file to the new Claude Code session in `/Users/parthgadhiya/Projects/retail-pos` and ask: *"Read CONTEXT.md and start with step 1 of §11."*
