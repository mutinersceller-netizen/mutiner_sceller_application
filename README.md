# Mútiner Sceller

**B2B AI treasury on Hedera testnet, with agent and supplier identity on ENS (Sepolia).**

Companies park idle cash in a safe instrument (a 5.2% APY money-market vault) and pay supplier invoices with **TKN-USD**, an ERC20 redeemable 1:1 for fiat. They keep their liquidity and their yield. Suppliers verify their backed payment on-chain and redeem it for a bank transfer.

Everything on-chain is real: the vault deposit, the token mint and burn, and the audit log are testnet transactions, and every hash, balance and status in the UI is read from the chain or the mirror node. The bank (SPEI/ACH), the incoming invoices, USDC (a mock token) and the yield are simulated. The UI labels each of them **Simulado / Simulated**.

- Live demo: [`(https://mutiner-sceller-application.vercel.app)`](https://mutiner-sceller-application.vercel.app) (no login)


---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js UI, ES/EN)"]
    UI[Treasury view / Collections view]
    MM[MetaMask on chain 296<br/>optional, supplier redeem]
  end

  subgraph Vercel["Vercel: Next.js /api routes (server only keys)"]
    ORCH[Orchestrator]
    TES[Treasurer agent<br/>LLM → typed plan]
    RISK[Risk agent<br/>LLM → OK/VETO]
    PAY[Payments agent<br/>ENS resolution]
    POL[Policy engine R1–R8]
    EXEC[Executor<br/>viem + @hashgraph/sdk]
  end

  subgraph Hedera["Hedera testnet (296)"]
    VAULT[SecureVault]
    TKN[TKNUSD]
    USDC[MockUSDC]
    HCS[(HCS audit topic)]
    MIRROR[Mirror node]
  end

  ENS[(ENS on Sepolia<br/>mutiner.eth)]
  REDIS[(Upstash Redis<br/>full proposals)]
  LLM[(LLM API)]

  UI -->|fetch / NDJSON stream| ORCH
  ORCH --> TES & RISK & PAY
  TES & RISK --> LLM
  PAY -->|addr 2147483944,<br/>mutiner.accepts| ENS
  ORCH --> POL
  POL -->|human approval| EXEC
  EXEC --> VAULT & TKN & USDC
  ORCH -->|hash only, < 1 KB| HCS
  ORCH --> REDIS
  UI -. receipts, audit .-> MIRROR
  MM -->|redeem| TKN
```

### Contracts (Solidity 0.8.24, 6 decimals)

| Contract | What it does |
|---|---|
| `MockUSDC` | ERC20 stand-in for USDC. Seed mints 500,000 to the treasury. **Simulated asset.** |
| `SecureVault` | The "Money Market 5.2% APY". `deposit` / `withdraw` (TREASURY role only), `principal`, `accrued()` = principal × 520 bps × elapsed / 365 days (**simulated yield**), `backing()` = principal. A withdrawal is refused if it would leave TKN-USD under-backed. Emits `Deposited` and `Withdrawn`. |
| `TKNUSD` (symbol **TKN-USD**) | `mintFor(to, amount)` is TREASURY only and reverts with `InsufficientBacking` if `totalSupply() + amount > vault.backing()`. `redeem(amount, bankRef)` burns the sender's tokens and emits `Redeemed(from, amount, bankRef)`. |

---

## How the agents decide

**Inputs** (read live, never typed by hand):

- MockUSDC balance of the treasury, `vault.principal()`, `vault.accrued()`, `vault.backing()` and `token.totalSupply()` from Hedera.
- Pending invoices (sample data). The supplier's address (`addr`, coinType `2147483944`, which is Hedera 296 per ENSIP-11) and payment preference (`mutiner.accepts`) come from ENS at request time.

**Agents** (each one has an ENS name under `mutiner.eth` with `description`, `url`, `mutiner.role` and `mutiner.hcs-topic` records):

| Agent | Type | Output |
|---|---|---|
| `tesorero.mutiner.eth` | LLM | Typed plan, validated with `zod` `.strict()`: `{ actions: [{ type: "vault.deposit" \| "vault.withdraw" \| "token.mintFor", amount }], verdict, reasoning: { es, en } }`. The plan holds **no address fields**, so any extra key is rejected. |
| `riesgo.mutiner.eth` | LLM | `OK` / `VETO` with bilingual reasoning. A veto blocks the proposal. |
| `pagos.mutiner.eth` | Deterministic | Resolves suppliers on ENS and checks how many pending invoices need fiat liquidity. |
| `orchestrator.mutiner.eth` | Deterministic | Combines verdicts and rules, stores the proposal in Redis and publishes `sha256(proposal)` to HCS. |

If the LLM is unreachable or returns JSON that fails the schema, the agent falls back to a deterministic plan. The UI then labels its output **"Reglas deterministas / Deterministic rules"** instead of "Language model (validated)". The policy engine always has the final say.

**Policy engine.** It runs at proposal time, and again at approval time (R7):

| Rule | Check |
|---|---|
| R1 | Human signature required. Nothing executes without the Approve click. |
| R2 | Minimum reserve of $100k stays liquid. |
| R3 | Placement ≤ 80% of idle cash. |
| R4 | Invoice ≤ $50k. |
| R5 | Supplier must sit directly under `proveedores.<ENS_PARENT>`. |
| R6 | On-chain backing: `totalSupply + amount ≤ vault.backing()`. The contract also enforces it. |
| R7 | Revalidation with fresh balances on approval, and the 15-min expiry. |
| R8 | Destinations are fixed: the vault and token come from env config, and the supplier address comes from ENS. It is re-resolved at approval and must match the address in the proposal. |

**Lifecycle:** `Borrador → Validada → Pendiente de aprobación → Aprobada → Ejecutada`, with exits to `Bloqueada por política`, `Rechazada`, `Caducada` (15 min) and `Fallida`. A failed step stops execution, is logged to HCS (`failure`) and is **never retried automatically**.

**HCS messages** (< 1 KB): `{ v, kind, agent, id, hash?, tx?, amount?, ref?, ts }`, where `kind` is one of `proposal`, `approval`, `rejection`, `execution`, `failure`, `expiry`, `fiat_payment` or `redemption`. Full proposals live in Upstash Redis, keyed by id.

---

## Real vs. simulated

| Item | Status | Where |
|---|---|---|
| Vault deposit (`approve` + `deposit`) | **Real**, Hedera testnet | HashScan link in the approval modal |
| TKN-USD `mintFor` to supplier | **Real**, Hedera testnet | Invoice card + supplier receipt |
| TKN-USD `redeem` (burn) | **Real**, Hedera testnet (supplier wallet, or demo signer) | Redemption modal, settlement history |
| Audit log | **Real**, HCS topic | Audit panel (mirror node) |
| Supplier/agent identity and preferences | **Real**, ENS Sepolia, resolved live | Onboarding, invoices, analysis |
| Balances, receipts, history | **Real**, read from chain / mirror node | KPIs, collections portal |
| USDC | Simulated (`MockUSDC`) | |
| Yield (5.2% APY) | Simulated (time-based `accrued()`) | Tagged "Rendimiento simulado" |
| Incoming invoices | Simulated sample data (`lib/server/invoices.ts`) | Tagged "Simulado" |
| Bank (SPEI/ACH), CLABE, folios | Simulated | Tagged "Simulado" |
| Fiat invoice payments | Simulated bank order (audited on HCS). Shown as a deduction from on-chain cash, with a label | KPI note |

---

## Deployed resources

Fill these in after running the scripts (they are also written to `deployments/hedera-testnet.json`):

| Resource | ID | Link |
|---|---|---|
| MockUSDC | `0x…` | `https://hashscan.io/testnet/contract/0x…` |
| SecureVault | `0x…` | `https://hashscan.io/testnet/contract/0x…` |
| TKNUSD | `0x…` | `https://hashscan.io/testnet/contract/0x…` |
| HCS audit topic | `0.0.…` | `https://hashscan.io/testnet/topic/0.0.…` |

ENS names (Sepolia): `mutiner.eth`, `orchestrator.mutiner.eth`, `tesorero.mutiner.eth`, `riesgo.mutiner.eth`, `pagos.mutiner.eth`, `proveedores.mutiner.eth`, `logistica.proveedores.mutiner.eth`, `consultoria.proveedores.mutiner.eth`, `suministros.proveedores.mutiner.eth`.

---

## Setup

### 0. Prerequisites

- Node 20+.
- A Hedera testnet **ECDSA (secp256k1)** account with an EVM alias (portal.hedera.com), funded with test HBAR. It is the operator, the treasury and the HCS submitter.
- A Sepolia wallet that owns `mutiner.eth` (or any `.eth` you own on Sepolia), with some Sepolia ETH.
- An LLM API key (Anthropic `sk-ant-…`, or any OpenAI-compatible key plus `LLM_BASE_URL`).
- An Upstash Redis database (REST URL + token).
- Two fresh ECDSA keys for the demo suppliers (`logistica`, `consultoria`). For example: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

### 1. Install and configure

```bash
npm install
cp .env.example .env.local   # fill HEDERA_*, SEPOLIA_RPC_URL, ENS_*, LLM_API_KEY, UPSTASH_*, DEMO_SUPPLIER_KEYS, APP_URL
```

### 2. Deploy and seed Hedera

```bash
npm run deploy        # compiles + deploys MockUSDC, SecureVault, TKNUSD; prints addresses → paste into .env.local
npm run seed          # TREASURY role to operator, 500,000 MockUSDC to treasury, 10 HBAR to each demo supplier
npm run create-topic  # HCS audit topic → paste HCS_TOPIC_ID into .env.local
```

### 3. ENS on Sepolia

```bash
npm run ens-setup     # subnames + text/addr records (works with wrapped or unwrapped parents)
```

If `mutiner.eth` is not available on Sepolia, register another name and change only `ENS_PARENT`.

### 4. Run and deploy

```bash
npm run dev           # http://localhost:3000
```

Push to a **public** GitHub repo, import it in Vercel and add the same env vars, **except** `ENS_OWNER_KEY` and `APP_URL`, which the scripts need but the app does not. Keep the deployment public (no Vercel auth), so the live demo works without login.

### Environment variables

| Var | Used by | Notes |
|---|---|---|
| `HEDERA_OPERATOR_ID`, `HEDERA_OPERATOR_KEY` | server, scripts | ECDSA. Raw hex or DER hex. |
| `HEDERA_RPC` | server, scripts | `https://testnet.hashio.io/api` |
| `TOKEN_ADDRESS`, `VAULT_ADDRESS`, `USDC_ADDRESS` | server | From `npm run deploy` |
| `HCS_TOPIC_ID` | server | From `npm run create-topic` |
| `SEPOLIA_RPC_URL`, `ENS_PARENT` | server, scripts | `ENS_PARENT` defaults to `mutiner.eth` |
| `LLM_API_KEY` (+ optional `LLM_MODEL`, `LLM_BASE_URL`) | server | Never sent to the client |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | server | Without them (local dev only) an in-memory store is used |
| `DEMO_SUPPLIER_KEYS` | server, scripts | Optional demo signer for redemption. Used only if the key's address equals the ENS-resolved address |
| `ENS_OWNER_KEY`, `APP_URL`, `ENS_RESOLVER` | scripts only | |

---

## API

| Route | Purpose |
|---|---|
| `GET /api/treasury/state` | On-chain KPIs (5 s cache) |
| `POST /api/proposals/placement` | Runs the agents, stores the proposal and publishes its hash to HCS. Reuses a pending one |
| `GET /api/proposals/:id` | Proposal (expiry evaluated on read) |
| `POST /api/proposals/:id/approve` | NDJSON stream: `revalidate → hcs_approval → approve → deposit → hcs_execution` (or `mint` for invoices) |
| `POST /api/proposals/:id/reject` | Rejection logged to HCS, no transaction |
| `GET /api/invoices` · `POST /api/invoices` | Invoice list with live ENS data · creates a token-payment proposal |
| `POST /api/invoices/fiat` | Simulated bank order, audited on HCS |
| `GET /api/receipts?name=<ens>` | Supplier balance, mint receipts and settlement history (mirror node) |
| `POST /api/redemptions` | NDJSON stream: `burn → verify (Redeemed event on mirror) → bank (simulated) → settled (HCS)` |
| `GET /api/audit` | Latest HCS messages from the mirror node |
| `GET /api/ens/resolve?name=` · `GET /api/agents` · `GET /api/agents/:role` | ENS resolution · agents' live records · the target of each agent's `url` record |
| `GET /api/health` | Hedera and Sepolia liveness for the top-bar indicators |

---

## Hybrid account, profile and receipts

- **One hybrid account.** Every user can run the treasury and also receive or redeem payments. A context switch in the top bar flips between *Treasury* and *Collections*; there is no role lock-in at sign-up.
- **Two-step onboarding.**
  1. *Continue with Google Passkey* prefills name, email and company, which the user can edit or confirm. Manual entry is also available.
  2. *Connect my MetaMask* uses `window.ethereum` when present, or *Create one now*, a 3-micro-step in-app guide.
  **Simulated in this build:** the passkey sign-in, and wallet creation (a random address with no private key). Both are labeled as simulated in the UI. Production would need a real WebAuthn/OAuth provider and MetaMask-side key creation.
- **Profile center** (avatar, top right), with four tabs:
  - *Details:* inline edit, deletion of optional fields, and account deletion behind a typed confirmation.
  - *Wallets:* add, rename, make primary and delete. Deletion is blocked for the last wallet and for the primary one.
  - *What I know about you:* confirm, edit, revoke, don't use or delete each learning.
  - *Assistant & settings:* pet, language, proactive-notification level, and the locked "always ask before moving funds" rule (R1).
  Account data lives in the browser (`localStorage`). Payments still go to the address published in the account's ENS name.
- **Navigation you can always undo.** Every view change goes into an in-app history. A top-left *← Back* button sits above each secondary view: profile tabs, collections and the switch between contexts. It also appears in onboarding (step 2, inside the wallet guide, and on the prefilled form, which keeps its data) and in drawers (audit log, analysis). `Alt + ←` goes back, and `Esc` closes panels.
- **Sign out.** It lives at the end of the user menu (avatar, top right), in crimson below a divider, and in a *Session* zone at the bottom of the profile. A short confirmation precedes it. Signing out keeps the account and settings, and the welcome screen signs back in with one click.
- **Bank accounts (fiat) + wallets (Web3).** The *Connected accounts* tab shows two sibling blocks.
  - **Bank accounts:** BBVA, Santander, Banorte, Citibanamex or Bank of America (ACH), with full CRUD and a primary account for redemptions. Validation is real: an 18-digit CLABE with its check digit and a bank-code match (012/014/072/002), or an ABA routing checksum plus a 6–17 digit account number. The only bank account cannot be deleted while tokens are pending redemption.
  - **Wallets:** add, rename, make primary and delete.
  Redemptions send the masked primary-account label as the payout destination. The bank transfer itself is still simulated.
- **Guided tour led by the AI pet.** Right after sign-up, a welcome card offers a 30-second tour (*Start quick tour* / *Skip tour for now*). It has 6 steps:
  1. the context switch
  2. governance and KPIs
  3. invoices with 1:1 backing
  4. collections and fiat redemption (the tour switches to Collections by itself)
  5. the floating assistant
  6. profile and accounts

  Each step dims the page to slate-950 at 40% and spotlights the module with a 4 px electric-purple ring, scrolling smoothly to it. A pet card shows *Step n of 6*, Back / Next / Finish and an always-visible *Skip* (or `Esc`). Keyboard focus stays trapped in the card. *Finish* returns to Treasury. The tour is read-only and never clicks anything for the user. Replay it anytime from the **?** button in the top bar or *Quick guide* in the user menu.
- **Branded receipts.** Investment placements, token payments and redemptions offer *Download receipt*. The receipt is drawn on a canvas with the brand font, the imagotype, an indigo top accent and an emerald *VERIFIED TRANSACTION* stamp. It lists the receipt number, timestamp, type, amount, origin and destination, the 1:1 backing, the Hedera tx hash and ID, and the HCS record. It downloads as a real A4 PDF (`pdf-lib`) or as a PNG. The footer states that the bank leg is simulated.

## Floating assistant (Mútiner AI)

- **Where it lives:** a WhatsApp-style floating button sits at the bottom right. It opens a persistent chat panel: 400 px wide on desktop, full screen on mobile. A numbered badge with a soft pulse signals new proactive messages.
- **Synced history:** the chat never starts empty. It logs what the app detects and decides: the placement opportunity, approvals, rejections, token and fiat payments, policy blocks, tokens received and fiat redemptions. Each entry is a summary card with its receipt link. The history and the chosen pet live above the views, so opening or closing the chat, switching role or changing language never resets them. Every message is rebuilt at render time in the active language.
- **Five pets:** cat (default), dog, hamster, ferret and parakeet, all as SVG line avatars. The choice updates the button, the header and every reply. It is stored in the browser and shown under *How you interact* in the memory section.
- **Answers:** role-aware chips plus free text. Replies come from a deterministic intent matcher (ES/EN) that reads the live app state: balances, invoices, the supplier's balance and history, and today's events. No LLM is involved. Instructions to move money are always answered with a reminder that only an explicit on-screen confirmation can do that. A preference instruction ("prioritize liquidity") produces a transparent-learning card with **Remember / Today only**, which writes to the governed memory.
- **Accessibility:** the panel is a `role="log"` with `aria-live="polite"`. Esc closes it and Enter sends. The button has a tooltip and an `aria-label`. The button and panel sit below modals and drawers, so they never cover their buttons.

## Design and accessibility notes

- **Light-first editorial look.** The background is `#F8FAFC`. Cards are white with a `1px #E2E8F0` border and 16 px corners. Headings and brand text use deep indigo `#16193B`, accents use electric purple `#6C63FF`, and soft surfaces use lavender `#EEF0FF`. The type is Plus Jakarta Sans.
- **Semantic colors are reserved for system states.** Emerald (`#059669`, surface `#ECFDF5`, border `#A7F3D0`) means success, executed or settled. Crimson (`#DC2626` / `#FEF2F2` / `#FECACA`) means an error or a required validation. Indigo (`#4F46E5` / `#EEF2FF`) means processing. They never decorate.
- **4.5:1 contrast everywhere.** White on `#6C63FF` is only 4.3:1, so CTAs rest on `#5A52E8` (5.5:1) and hover to `#4F46E5` (6.3:1). Purple `#6C63FF` stays on icons, borders, the logo and the focus ring. Text inside success and error notices stays deep indigo, while the semantic color carries the icon, border and surface, because emerald and crimson text on their own tints fall under 4.5:1.
- **Reduced cognitive load.** The top bar has four elements: logo, active role with *Switch role*, *Audit log*, and ES | EN. Network badges live in a *Network status* popover in the hero card.
- **Visible system status.** Every operation shows an animated progress card ("Step n of N"). Each outcome raises a toast and a persistent banner with a link to its receipt. Errors explain what happened, what didn't move and what to do next.
- **Accessibility.** Badges and alerts always pair an icon with text. Targets are at least 44 × 44 px with a visible focus ring. Modals and drawers trap focus and close with Esc. Progress is announced through `aria-live`.

## Security

- All keys stay on the server. The browser only receives public config (`/api/config`).
- The LLM never signs and never picks destinations. Its output is schema-validated against a closed action list, then checked by the policy engine before and after human approval.
- Redis locks prevent double execution of a proposal or fiat order.
