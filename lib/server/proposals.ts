import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import type { Address } from 'viem';
import { tokenAbi, usdcAbi, vaultAbi, toUnits, ACCEPTS_TOKEN } from '@/lib/chain';
import type { L10n, Proposal, StepEvent, TxRef } from '@/lib/types';
import { orchestrator, paymentsAgentForPlacement, riskAgent, treasurerAgent } from './agents';
import { resolveSupplier, suppliersParent } from './ens';
import { env } from './env';
import { UserError, technicalDetail } from './errors';
import { publishAudit } from './hcs';
import { confirmEvmTx, hederaWallet, invalidateTreasuryCache, readTreasuryState } from './hedera';
import { findInvoice, getInvoiceRecord, invoiceEns, listInvoices, setInvoiceRecord } from './invoices';
import { allPass, evalInvoice, evalPlacement, maxSafePlacement, POLICY } from './policy';
import { store } from './store';

const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const KEEP = 60 * 60 * 24 * 30; // 30 days in Redis

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

/** sha256 over the decision-relevant fields. This hash is what goes to HCS. */
function proposalHash(p: Proposal): string {
  const core = {
    id: p.id,
    kind: p.kind,
    createdAt: p.createdAt,
    expiresAt: p.expiresAt,
    actions: p.actions,
    recipient: p.recipient ?? null,
    invoiceId: p.invoiceId ?? null,
    agents: p.agents.map((a) => [a.ens, a.verdict, a.source]),
    rules: p.rules.map((r) => [r.id, r.ok]),
  };
  return '0x' + createHash('sha256').update(JSON.stringify(core)).digest('hex');
}

async function save(p: Proposal) {
  await store.set(`proposal:${p.id}`, p, { ex: KEEP });
}

export async function getProposal(id: string): Promise<Proposal | null> {
  const p = await store.get<Proposal>(`proposal:${id}`);
  if (!p) return null;
  if (p.status === 'pending' && Date.now() > p.expiresAt) {
    p.status = 'expired';
    await save(p);
    publishAudit({ kind: 'expiry', agent: `orchestrator.${env.ensParent}`, id: p.id, hash: p.hash }).catch(() => {});
  }
  return p;
}

function failedRulesMessage(p: Proposal): L10n {
  const failed = p.rules.filter((r) => !r.ok);
  return {
    es: `Bloqueada por política. ${failed.map((r) => `${r.id}: ${r.text.es}`).join(' ')}`.trim(),
    en: `Blocked by policy. ${failed.map((r) => `${r.id}: ${r.text.en}`).join(' ')}`.trim(),
  };
}

// ---------------------------------------------------------------------------
// Placement proposal (Treasury view, on load)
// ---------------------------------------------------------------------------

export async function createPlacementProposal(): Promise<{ proposal: Proposal | null; last: Proposal | null }> {
  const currentId = await store.get<string>('placement:current');
  if (currentId) {
    const cur = await getProposal(currentId);
    if (cur && (cur.status === 'pending' || cur.status === 'blocked')) return { proposal: cur, last: null };
  }

  // Avoid duplicate proposals (and duplicate HCS messages) from concurrent page loads.
  if (!(await store.setNx('placement:creating', 1, 90))) {
    for (let i = 0; i < 30; i++) {
      await sleep(1_000);
      const id = await store.get<string>('placement:current');
      const p = id ? await getProposal(id) : null;
      if (p && (p.status === 'pending' || p.status === 'blocked')) return { proposal: p, last: null };
      if (!(await store.get('placement:creating'))) break;
    }
  }

  try {
    const state = await readTreasuryState({ fresh: true });
    const maxSafe = maxSafePlacement(state.liquid);
    const lastId = await store.get<string>('placement:last');
    const last = lastId ? await getProposal(lastId) : null;
    if (maxSafe <= 0) return { proposal: null, last };

    const invoices = await listInvoices();
    const pending = invoices.filter((i) => i.status === 'pending' || i.status === 'blocked');
    const tokenSum = pending.filter((i) => i.suggestion === 'token').reduce((s, i) => s + i.amount, 0);
    const fiatSum = pending.filter((i) => i.suggestion === 'fiat').reduce((s, i) => s + i.amount, 0);

    const treasurer = await treasurerAgent(state, maxSafe, tokenSum + fiatSum);
    const actions = treasurer.actions;
    const deposit = actions.filter((a) => a.type === 'vault.deposit').reduce((s, a) => s + a.amount, 0);
    const rules = evalPlacement({ idle: state.liquid, actions, phase: 'propose' });
    const risk = await riskAgent(
      { task: 'placement', idleCashUSD: state.liquid, proposedDepositUSD: deposit, instrument: 'SecureVault 5.2% APY' },
      rules,
    );
    const payments = paymentsAgentForPlacement(state.liquid - deposit, tokenSum, fiatSum);
    const summary: L10n = {
      es: `Invertir ${usd(deposit)} en el instrumento seguro y conservar ${usd(state.liquid - deposit)} disponibles.`,
      en: `Invest ${usd(deposit)} in the safe instrument and keep ${usd(state.liquid - deposit)} available.`,
    };
    const agents = [treasurer.output, risk, payments];
    const orch = orchestrator(agents, rules, summary);
    const now = Date.now();
    const p: Proposal = {
      id: newId('P'),
      kind: 'placement',
      status: orch.verdict === 'OK' && allPass(rules) ? 'pending' : 'blocked',
      createdAt: now,
      expiresAt: now + POLICY.proposalTtlMs,
      summary,
      actions,
      agents: [orch, ...agents],
      rules,
      hash: '',
      hcs: {},
      txs: [],
    };
    if (p.status === 'blocked') p.error = { message: failedRulesMessage(p) };
    p.hash = proposalHash(p);
    p.hcs.proposal = await publishAudit({ kind: 'proposal', agent: orch.ens, id: p.id, hash: p.hash, amount: deposit });
    await save(p);
    await store.set('placement:current', p.id, { ex: KEEP });
    return { proposal: p, last: null };
  } finally {
    await store.del('placement:creating');
  }
}

// ---------------------------------------------------------------------------
// Invoice payment proposal (Pay with token)
// ---------------------------------------------------------------------------

export async function createInvoiceProposal(invoiceId: string): Promise<Proposal> {
  const inv = findInvoice(invoiceId);
  if (!inv) throw new UserError({ es: 'Factura no encontrada.', en: 'Invoice not found.' }, undefined, 404);
  const rec = await getInvoiceRecord(inv.id);
  if (rec.status === 'paid_token' || rec.status === 'paid_fiat') {
    throw new UserError({ es: 'Esta factura ya está pagada.', en: 'This invoice is already paid.' }, undefined, 409);
  }
  if (rec.proposalId) {
    const existing = await getProposal(rec.proposalId);
    if (existing?.status === 'pending') return existing;
  }

  const ens = invoiceEns(inv);
  const [res, state] = await Promise.all([resolveSupplier(ens), readTreasuryState({ fresh: true })]);
  if (res.valid && res.accepts !== ACCEPTS_TOKEN) {
    throw new UserError({
      es: `El proveedor publica en ENS que acepta "${res.accepts ?? '—'}", no TKN-USD. Usa el pago en fiat.`,
      en: `The supplier publishes in ENS that it accepts "${res.accepts ?? '—'}", not TKN-USD. Use the fiat payment.`,
    });
  }
  const rules = evalInvoice({
    amount: inv.amount,
    ens,
    underParent: res.underParent,
    parent: suppliersParent(),
    address: res.address,
    backing: state.backing,
    supply: state.tokenSupply,
    phase: 'propose',
  });
  const dailyYield = (state.principal * 0.052) / 365;
  const payments = {
    role: 'pagos' as const,
    ens: `pagos.${env.ensParent}`,
    verdict: res.address ? ('OK' as const) : ('VETO' as const),
    source: 'rules' as const,
    reasoning: res.address
      ? {
          es: `Resolví ${ens} en ENS Sepolia: dirección Hedera ${res.address}, preferencia ${res.accepts}.`,
          en: `Resolved ${ens} on ENS Sepolia: Hedera address ${res.address}, preference ${res.accepts}.`,
        }
      : {
          es: `No pude resolver una dirección Hedera para ${ens}.`,
          en: `Could not resolve a Hedera address for ${ens}.`,
        },
  };
  const treasurer = {
    role: 'tesorero' as const,
    ens: `tesorero.${env.ensParent}`,
    verdict: 'OK' as const,
    source: 'rules' as const,
    reasoning: {
      es: `Pagar con token no retira capital: ${usd(state.principal)} siguen invertidos (~${usd(Math.round(dailyYield * 100) / 100)}/día).`,
      en: `Paying with token withdraws no capital: ${usd(state.principal)} stays invested (~${usd(Math.round(dailyYield * 100) / 100)}/day).`,
    },
  };
  const risk = await riskAgent(
    {
      task: 'invoice payment with backed token',
      supplierEns: ens,
      amountUSD: inv.amount,
      outstandingTokenUSD: state.tokenSupply,
      backingUSD: state.backing,
    },
    rules,
  );
  const summary: L10n = {
    es: `Emitir ${inv.amount.toLocaleString('es-MX')} TKN-USD a ${ens}.`,
    en: `Issue ${inv.amount.toLocaleString('en-US')} TKN-USD to ${ens}.`,
  };
  const agents = [payments, treasurer, risk];
  const orch = orchestrator(agents, rules, summary);
  const now = Date.now();
  const p: Proposal = {
    id: newId('F'),
    kind: 'invoice',
    status: orch.verdict === 'OK' && allPass(rules) ? 'pending' : 'blocked',
    createdAt: now,
    expiresAt: now + POLICY.proposalTtlMs,
    summary,
    actions: [{ type: 'token.mintFor', amount: inv.amount }],
    recipient: res.address ? { ens, address: res.address } : undefined,
    invoiceId: inv.id,
    agents: [orch, ...agents],
    rules,
    hash: '',
    hcs: {},
    txs: [],
  };
  if (p.status === 'blocked') p.error = { message: failedRulesMessage(p) };
  p.hash = proposalHash(p);
  p.hcs.proposal = await publishAudit({ kind: 'proposal', agent: orch.ens, id: p.id, hash: p.hash, amount: inv.amount });
  await save(p);
  await setInvoiceRecord(inv.id, {
    status: p.status === 'blocked' ? 'blocked' : 'pending',
    blockedReason: p.status === 'blocked' ? p.error?.message : undefined,
    proposalId: p.id,
  });
  return p;
}

// ---------------------------------------------------------------------------
// Approval → execution (streamed step by step)
// ---------------------------------------------------------------------------

type Emit = (e: StepEvent) => void;

export async function approveProposal(id: string, emit: Emit): Promise<Proposal> {
  if (!(await store.setNx(`lock:${id}`, 1, 180))) {
    throw new UserError(
      { es: 'Esta propuesta ya se está ejecutando.', en: 'This proposal is already being executed.' },
      undefined,
      409,
    );
  }
  let p: Proposal | null = null;
  let step = 'revalidate';
  try {
    p = await getProposal(id);
    if (!p) throw new UserError({ es: 'Propuesta no encontrada.', en: 'Proposal not found.' }, undefined, 404);

    // 1 — Revalidate (R7)
    emit({ type: 'step', step, status: 'running' });
    if (p.status === 'expired') {
      throw new UserError({
        es: 'La propuesta caducó. No se movió dinero. Genera una nueva.',
        en: 'The proposal expired. No money moved. Generate a new one.',
      });
    }
    if (p.status !== 'pending') {
      throw new UserError({
        es: `La propuesta no está pendiente (estado: ${p.status}). No se movió dinero.`,
        en: `The proposal is not pending (status: ${p.status}). No money moved.`,
      });
    }
    const state = await readTreasuryState({ fresh: true });
    let recipient: Address | null = null;
    if (p.kind === 'placement') {
      p.rules = evalPlacement({ idle: state.liquid, actions: p.actions, phase: 'approve', notExpired: true });
    } else {
      const res = await resolveSupplier(p.recipient?.ens ?? '');
      recipient = res.address;
      p.rules = evalInvoice({
        amount: p.actions[0]?.amount ?? 0,
        ens: res.name,
        underParent: res.underParent,
        parent: suppliersParent(),
        address: res.address,
        expectedAddress: p.recipient?.address,
        backing: state.backing,
        supply: state.tokenSupply,
        phase: 'approve',
        notExpired: true,
      });
    }
    if (!allPass(p.rules)) {
      p.status = 'blocked';
      p.error = { message: failedRulesMessage(p) };
      await save(p);
      if (p.invoiceId) await setInvoiceRecord(p.invoiceId, { status: 'blocked', blockedReason: p.error.message, proposalId: p.id });
      throw new UserError({
        es: `${p.error.message.es} No se movió dinero.`,
        en: `${p.error.message.en} No money moved.`,
      });
    }
    emit({ type: 'step', step, status: 'done' });

    // 2 — Approval on HCS (R1)
    step = 'hcs_approval';
    emit({ type: 'step', step, status: 'running' });
    p.hcs.approval = await publishAudit({ kind: 'approval', agent: 'human', id: p.id, hash: p.hash });
    p.status = 'approved';
    await save(p);
    emit({ type: 'step', step, status: 'done', tx: p.hcs.approval });

    const wallet = hederaWallet();
    let lastTx: TxRef | undefined;
    if (p.kind === 'placement') {
      const amount = toUnits(p.actions.reduce((s, a) => s + a.amount, 0));
      // 3 — approve
      step = 'approve';
      emit({ type: 'step', step, status: 'running' });
      const h1 = await wallet.writeContract({
        address: env.usdc,
        abi: usdcAbi,
        functionName: 'approve',
        args: [env.vault, amount],
      });
      const t1 = await confirmEvmTx(h1);
      p.txs.push({ label: 'approve', ref: t1 });
      await save(p);
      emit({ type: 'step', step, status: 'done', tx: t1 });
      // 4 — deposit
      step = 'deposit';
      emit({ type: 'step', step, status: 'running' });
      const h2 = await wallet.writeContract({ address: env.vault, abi: vaultAbi, functionName: 'deposit', args: [amount] });
      lastTx = await confirmEvmTx(h2);
      p.txs.push({ label: 'deposit', ref: lastTx });
      await save(p);
      emit({ type: 'step', step, status: 'done', tx: lastTx });
    } else {
      // 3 — mintFor to the ENS-resolved address
      step = 'mint';
      emit({ type: 'step', step, status: 'running' });
      const amount = toUnits(p.actions[0]!.amount);
      const h = await wallet.writeContract({
        address: env.token,
        abi: tokenAbi,
        functionName: 'mintFor',
        args: [recipient!, amount],
      });
      lastTx = await confirmEvmTx(h);
      p.txs.push({ label: 'mint', ref: lastTx });
      await save(p);
      await setInvoiceRecord(p.invoiceId!, { status: 'paid_token', tx: lastTx, proposalId: p.id });
      emit({ type: 'step', step, status: 'done', tx: lastTx });
    }

    // 5 — Execution on HCS
    step = 'hcs_execution';
    emit({ type: 'step', step, status: 'running' });
    p.hcs.execution = await publishAudit({
      kind: 'execution',
      agent: `orchestrator.${env.ensParent}`,
      id: p.id,
      hash: p.hash,
      tx: lastTx?.txId ?? lastTx?.hash,
    });
    p.status = 'executed';
    p.executedAt = Date.now();
    p.error = undefined;
    await save(p);
    emit({ type: 'step', step, status: 'done', tx: p.hcs.execution });
    if (p.kind === 'placement') {
      await store.del('placement:current');
      await store.set('placement:last', p.id, { ex: KEEP });
    }
    invalidateTreasuryCache();
    return p;
  } catch (err) {
    const u = err instanceof UserError ? err : null;
    emit({ type: 'step', step, status: 'error', message: u?.msg });
    if (p && !u) {
      // An on-chain or HCS step failed: stop, mark failed, never auto-retry.
      p.status = 'failed';
      p.error = {
        message: {
          es: `Falló el paso "${step}". Los pasos anteriores quedaron registrados; no se reintentará automáticamente.`,
          en: `Step "${step}" failed. Earlier steps are on record; it will not be retried automatically.`,
        },
        detail: technicalDetail(err),
      };
      await save(p);
      if (p.kind === 'placement') await store.del('placement:current');
      try {
        p.hcs.failure = await publishAudit({ kind: 'failure', agent: `orchestrator.${env.ensParent}`, id: p.id, hash: p.hash });
        await save(p);
      } catch {
        /* audit of a failure is best effort */
      }
      throw new UserError(p.error.message, p.error.detail, 502);
    }
    throw err;
  } finally {
    await store.del(`lock:${id}`);
  }
}

export async function rejectProposal(id: string): Promise<Proposal> {
  const p = await getProposal(id);
  if (!p) throw new UserError({ es: 'Propuesta no encontrada.', en: 'Proposal not found.' }, undefined, 404);
  if (p.status !== 'pending' && p.status !== 'blocked') {
    throw new UserError({
      es: `No se puede rechazar una propuesta en estado ${p.status}.`,
      en: `A proposal in status ${p.status} cannot be rejected.`,
    });
  }
  p.hcs.rejection = await publishAudit({ kind: 'rejection', agent: 'human', id: p.id, hash: p.hash });
  p.status = 'rejected';
  await save(p);
  if (p.kind === 'placement') await store.del('placement:current');
  if (p.invoiceId) await setInvoiceRecord(p.invoiceId, { status: 'pending' });
  return p;
}
