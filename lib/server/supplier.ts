import 'server-only';
import { randomInt } from 'node:crypto';
import { decodeEventLog, getAddress, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { fromUnits, hashscanTx, tokenAbi } from '@/lib/chain';
import type { SettlementRow, StepEvent, TxRef } from '@/lib/types';
import { resolveSupplier } from './ens';
import { env } from './env';
import { UserError } from './errors';
import { publishAudit } from './hcs';
import { hederaPublic, hederaWallet, invalidateTreasuryCache, readTreasuryState } from './hedera';
import { findInvoice, getInvoiceRecord, setInvoiceRecord } from './invoices';
import { contractLogs, txIdAtTimestamp, waitForMirrorTx, type MirrorLog } from './mirror';
import { store } from './store';

const ZERO = '0x0000000000000000000000000000000000000000';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface BankRecord {
  folio: string;
  amount: number;
  account: string;
  at: number;
}

type Decoded =
  | { eventName: 'Transfer'; args: { from: Address; to: Address; value: bigint } }
  | { eventName: 'Redeemed'; args: { from: Address; amount: bigint; bankRef: string } };

function decode(log: MirrorLog): Decoded | null {
  try {
    const d = decodeEventLog({
      abi: tokenAbi,
      data: log.data as Hex,
      topics: log.topics as [Hex, ...Hex[]],
    });
    if (d.eventName === 'Transfer' || d.eventName === 'Redeemed') return d as unknown as Decoded;
    return null;
  } catch {
    return null;
  }
}

/** Mirror timestamps are "seconds.nanos" strings. */
const tsMs = (ts: string) => Math.round(Number(ts) * 1000);

async function txRefFor(log: MirrorLog): Promise<TxRef> {
  const txId = await txIdAtTimestamp(log.timestamp).catch(() => undefined);
  return { hash: log.transaction_hash, txId, url: hashscanTx(txId ?? log.transaction_hash) };
}

export async function supplierActivity(address: Address) {
  const [balance, logs] = await Promise.all([
    hederaPublic().readContract({ address: env.token, abi: tokenAbi, functionName: 'balanceOf', args: [address] }),
    contractLogs(env.token),
  ]);
  const me = address.toLowerCase();
  const relevant: { log: MirrorLog; d: Decoded }[] = [];
  for (const log of logs) {
    const d = decode(log);
    if (!d) continue;
    if (d.eventName === 'Transfer' && d.args.to.toLowerCase() === me && d.args.from === ZERO) relevant.push({ log, d });
    if (d.eventName === 'Redeemed' && d.args.from.toLowerCase() === me) relevant.push({ log, d });
    if (relevant.length >= 20) break;
  }
  const history: SettlementRow[] = await Promise.all(
    relevant.map(async ({ log, d }): Promise<SettlementRow> => {
      const tx = await txRefFor(log);
      if (d.eventName === 'Transfer') {
        return { kind: 'received', timestamp: tsMs(log.timestamp), amount: fromUnits(d.args.value), tx, status: 'received' };
      }
      const bank = await store.get<BankRecord>(`bank:${d.args.bankRef}`);
      return {
        kind: 'redeemed',
        timestamp: tsMs(log.timestamp),
        amount: fromUnits(d.args.amount),
        tx,
        bankRef: d.args.bankRef,
        folio: bank?.folio,
        status: bank ? 'settled' : 'processing',
      };
    }),
  );
  const latestReceipt = history.find((h) => h.kind === 'received');
  return { balance: fromUnits(balance), history, latestReceipt };
}

// ---------------------------------------------------------------------------
// Redemption: burn on Hedera → verify on mirror → simulated SPEI/ACH → HCS
// ---------------------------------------------------------------------------

type Emit = (e: StepEvent) => void;

export async function redeem(
  input: { name: string; bankRef: string; mode: 'demo' | 'wallet'; hash?: string; payout?: string },
  emit: Emit,
) {
  if (!/^MS-[A-Z0-9-]{4,40}$/.test(input.bankRef)) {
    throw new UserError({ es: 'Referencia bancaria inválida.', en: 'Invalid bank reference.' });
  }
  const res = await resolveSupplier(input.name);
  if (!res.valid || !res.address) {
    throw new UserError(
      res.error ?? { es: 'No se pudo resolver el proveedor en ENS.', en: 'Could not resolve the supplier on ENS.' },
    );
  }
  const supplier = res.address;
  let step = 'burn';
  try {
    emit({ type: 'step', step, status: 'running' });
    let hash: Hex;
    if (input.mode === 'demo') {
      const key = env.demoSupplierKeys.find((k) => privateKeyToAccount(k).address.toLowerCase() === supplier.toLowerCase());
      if (!key) {
        throw new UserError({
          es: 'No hay firma de demostración para este proveedor. Conecta tu wallet para firmar. No se movió dinero.',
          en: 'No demo signer for this supplier. Connect your wallet to sign. No money moved.',
        });
      }
      const balance = await hederaPublic().readContract({
        address: env.token,
        abi: tokenAbi,
        functionName: 'balanceOf',
        args: [supplier],
      });
      if (balance === 0n) {
        throw new UserError({ es: 'No tienes TKN-USD para canjear.', en: 'You have no TKN-USD to redeem.' });
      }
      if (!(await store.setNx(`bankref:${input.bankRef}`, 1, 60 * 60 * 24 * 30))) {
        throw new UserError({ es: 'Referencia ya utilizada.', en: 'Reference already used.' }, undefined, 409);
      }
      hash = await hederaWallet(privateKeyToAccount(key)).writeContract({
        address: env.token,
        abi: tokenAbi,
        functionName: 'redeem',
        args: [balance, input.bankRef],
      });
      const receipt = await hederaPublic().waitForTransactionReceipt({ hash, timeout: 60_000, pollingInterval: 1_000 });
      if (receipt.status !== 'success') throw new Error('Burn transaction reverted');
    } else {
      if (!input.hash || !/^0x[0-9a-fA-F]{64}$/.test(input.hash)) {
        throw new UserError({ es: 'Falta el hash de la transacción firmada.', en: 'Missing signed transaction hash.' });
      }
      hash = input.hash as Hex;
      await store.setNx(`bankref:${input.bankRef}`, 1, 60 * 60 * 24 * 30);
    }
    emit({ type: 'step', step, status: 'done', tx: { hash, url: hashscanTx(hash) } });

    // Verify on the mirror node: the Redeemed event must exist, come from the ENS address and carry our bankRef.
    step = 'verify';
    emit({ type: 'step', step, status: 'running' });
    const mirror = await waitForMirrorTx(hash, 30_000);
    if (!mirror) throw new Error('Mirror node did not index the burn in time');
    const findRedeemed = async (): Promise<{ amount: number } | null> => {
      for (let i = 0; i < 8; i++) {
        const logs = await contractLogs(env.token, 1);
        for (const log of logs) {
          if (log.transaction_hash.toLowerCase() !== hash.toLowerCase()) continue;
          const d = decode(log);
          if (
            d?.eventName === 'Redeemed' &&
            getAddress(d.args.from) === getAddress(supplier) &&
            d.args.bankRef === input.bankRef
          ) {
            return { amount: fromUnits(d.args.amount) };
          }
        }
        await sleep(1_500);
      }
      return null;
    };
    const event = await findRedeemed();
    if (!event) {
      throw new UserError({
        es: 'No encontramos el evento de quema esperado en Hedera para este proveedor y referencia. No se envió transferencia bancaria.',
        en: 'The expected burn event was not found on Hedera for this supplier and reference. No bank transfer was sent.',
      });
    }
    const burnTx: TxRef = { hash, txId: mirror.txId, url: hashscanTx(mirror.txId ?? hash) };
    emit({ type: 'step', step, status: 'done', tx: burnTx });

    // Simulated bank transfer.
    step = 'bank';
    emit({ type: 'step', step, status: 'running' });
    await sleep(1_200);
    const folio = `SPEI-${new Date().getFullYear()}${String(randomInt(0, 1e8)).padStart(8, '0')}`;
    const bank: BankRecord = { folio, amount: event.amount, account: input.payout || 'CLABE ****4821', at: Date.now() };
    await store.set(`bank:${input.bankRef}`, bank);
    emit({ type: 'step', step, status: 'done' });

    step = 'settled';
    emit({ type: 'step', step, status: 'running' });
    const audit = await publishAudit({
      kind: 'redemption',
      agent: res.name,
      id: input.bankRef,
      tx: burnTx.txId ?? hash,
      amount: event.amount,
      ref: folio,
    });
    emit({ type: 'step', step, status: 'done', tx: audit });
    invalidateTreasuryCache();
    return { folio, amount: event.amount, bankRef: input.bankRef, burnTx, audit, account: bank.account };
  } catch (err) {
    emit({ type: 'step', step, status: 'error', message: err instanceof UserError ? err.msg : undefined });
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Fiat invoice payment (bank simulated) — audited on HCS
// ---------------------------------------------------------------------------

export async function payInvoiceFiat(invoiceId: string) {
  const inv = findInvoice(invoiceId);
  if (!inv) throw new UserError({ es: 'Factura no encontrada.', en: 'Invoice not found.' }, undefined, 404);
  const rec = await getInvoiceRecord(inv.id);
  if (rec.status === 'paid_fiat' || rec.status === 'paid_token') {
    throw new UserError({ es: 'Esta factura ya está pagada.', en: 'This invoice is already paid.' }, undefined, 409);
  }
  if (!(await store.setNx(`lock:fiat:${inv.id}`, 1, 60))) {
    throw new UserError({ es: 'El pago ya está en proceso.', en: 'The payment is already in progress.' }, undefined, 409);
  }
  try {
    const state = await readTreasuryState({ fresh: true });
    if (inv.amount > state.liquid) {
      const fmt = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2 }) + ' USD';
      throw new UserError({
        es: `No tienes efectivo suficiente para pagar ${fmt(inv.amount)} por transferencia (disponible: ${fmt(state.liquid)}). Paga con token ERC20 si el proveedor lo acepta, o libera capital del instrumento. No se movió dinero.`,
        en: `You don't have enough cash to pay ${fmt(inv.amount)} by transfer (available: ${fmt(state.liquid)}). Pay with the ERC20 token if the supplier accepts it, or free up capital first. No money moved.`,
      });
    }
    await sleep(800);
    const folio = `SPEI-${new Date().getFullYear()}${String(randomInt(0, 1e8)).padStart(8, '0')}`;
    await store.incrByFloat('fiat:total', inv.amount);
    const audit = await publishAudit({
      kind: 'fiat_payment',
      agent: `pagos.${env.ensParent}`,
      id: inv.id,
      amount: inv.amount,
      ref: folio,
    });
    await setInvoiceRecord(inv.id, { status: 'paid_fiat', folio, tx: audit });
    invalidateTreasuryCache();
    return { folio, audit };
  } finally {
    await store.del(`lock:fiat:${inv.id}`);
  }
}
