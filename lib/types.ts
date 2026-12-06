// Types shared by the server (API routes) and the client (UI). No secrets here.

export type Lang = 'es' | 'en';
export type L10n = { es: string; en: string };

export type ProposalStatus =
  | 'draft'
  | 'validated'
  | 'pending'
  | 'approved'
  | 'executed'
  | 'blocked'
  | 'rejected'
  | 'expired'
  | 'failed';

export type RuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8';
export interface RuleResult {
  id: RuleId;
  ok: boolean;
  text: L10n;
}

export type AgentRole = 'orchestrator' | 'tesorero' | 'riesgo' | 'pagos';
export interface AgentOutput {
  role: AgentRole;
  ens: string;
  verdict: 'OK' | 'VETO';
  reasoning: L10n;
  /** 'llm' = produced by the model and schema-validated; 'rules' = deterministic code. */
  source: 'llm' | 'rules';
}

/** Closed list of actions an agent may propose. No addresses: destinations come from config/ENS. */
export type ActionType = 'vault.deposit' | 'vault.withdraw' | 'token.mintFor';
export interface PlanAction {
  type: ActionType;
  /** USD, 2 decimals max. */
  amount: number;
}

export interface TxRef {
  /** EVM hash (contract calls) — absent for HCS messages. */
  hash?: string;
  /** Hedera transaction id, mirror format 0.0.x-sss-nnn. */
  txId?: string;
  url: string;
}

export interface Proposal {
  id: string;
  kind: 'placement' | 'invoice';
  status: ProposalStatus;
  createdAt: number;
  expiresAt: number;
  executedAt?: number;
  summary: L10n;
  actions: PlanAction[];
  /** For invoice payments: resolved live from ENS by the Payments agent (never from the LLM). */
  recipient?: { ens: string; address: string };
  invoiceId?: string;
  agents: AgentOutput[];
  rules: RuleResult[];
  hash: string;
  hcs: Partial<Record<'proposal' | 'approval' | 'execution' | 'rejection' | 'failure', TxRef>>;
  txs: { label: 'approve' | 'deposit' | 'withdraw' | 'mint'; ref: TxRef }[];
  error?: { message: L10n; detail?: string };
}

export interface TreasuryState {
  treasury: string;
  /** MockUSDC balance of the treasury, read on-chain. */
  liquidOnchain: number;
  /** Sum of simulated fiat invoice payments (bank simulated). */
  fiatSimulated: number;
  /** liquidOnchain − fiatSimulated, the figure shown in the KPI. */
  liquid: number;
  principal: number;
  accrued: number;
  backing: number;
  tokenSupply: number;
  apyBps: number;
  block: string;
  readAt: number;
}

export type InvoiceStatus = 'pending' | 'blocked' | 'paid_token' | 'paid_fiat';
export interface InvoiceView {
  id: string;
  supplier: string;
  ens: string;
  amount: number;
  dueDate: number;
  floatDays: number;
  accepts: string | null;
  address: string | null;
  suggestion: 'token' | 'fiat';
  suggestionText: L10n;
  ensError?: L10n;
  status: InvoiceStatus;
  blockedReason?: L10n;
  tx?: TxRef;
  folio?: string;
  proposalId?: string;
  /** When the invoice was paid (token or fiat). */
  paidAt?: number;
}

export interface StepEvent {
  type: 'step';
  step: string;
  status: 'running' | 'done' | 'error';
  tx?: TxRef;
  message?: L10n;
}
export interface ResultEvent<T = unknown> {
  type: 'result';
  data: T;
}
export interface ErrorEvent {
  type: 'error';
  message: L10n;
  detail?: string;
}
export type StreamEvent = StepEvent | ResultEvent | ErrorEvent;

export interface SettlementRow {
  kind: 'received' | 'redeemed';
  timestamp: number;
  amount: number;
  tx: TxRef;
  bankRef?: string;
  folio?: string;
  status: 'received' | 'processing' | 'settled';
}

export interface AuditEntry {
  seq: number;
  consensusAt: number;
  kind: string;
  agent?: string;
  proposalId?: string;
  hash?: string;
  url: string;
}
