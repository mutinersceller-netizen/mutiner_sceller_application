'use client';
import { BadgeCheck, Banknote, Check, Copy, Landmark, RefreshCw, Server, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { createWalletClient, custom, getAddress, type EIP1193Provider } from 'viem';
import { api, ApiError, streamSteps } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import { hederaTestnet, toUnits, tokenAbi, HEDERA_CHAIN_ID, shortHex } from '@/lib/chain';
import type { L10n, SettlementRow, TxRef } from '@/lib/types';
import { NetworkStatus } from '../NetworkStatus';
import { useAssistant } from '../assistant/AssistantProvider';
import { useAccount } from '../account/AccountProvider';
import { bankInfo, maskBank } from '@/lib/client/account';
import { ReceiptButton } from '../receipt/ReceiptButton';
import type { ReceiptData } from '@/lib/client/receipt';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { Button, ErrorNotice, Hash, Notice, SettlementBadge, SimTag, Skeleton, cardCls, type NoticeInput } from '../ui/primitives';
import { applyStep, initSteps, Steps, type StepState } from '../ui/Steps';

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

type Err = { message: L10n; detail?: string };
interface Receipts {
  supplier: { name: string; address: string; displayName: string | null };
  balance: number;
  history: SettlementRow[];
  latestReceipt?: SettlementRow;
}
interface Config {
  tokenAddress: `0x${string}`;
  rpc: string;
}
interface RedeemResult {
  folio: string;
  amount: number;
  bankRef: string;
  burnTx: TxRef;
  audit: TxRef;
  account: string;
  at?: number;
}

const STEP_IDS = ['burn', 'verify', 'bank', 'settled'];

function newBankRef() {
  return `MS-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

/** Signs redeem() with the supplier's own wallet on Hedera testnet (chain 296). */
async function signWithWallet(cfg: Config, expected: string, amount: number, bankRef: string): Promise<`0x${string}`> {
  const eth = window.ethereum;
  if (!eth) throw new ApiError({ es: 'No detectamos una wallet en este navegador.', en: "We didn't detect a wallet in this browser." });
  const chainHex = `0x${HEDERA_CHAIN_ID.toString(16)}` as const;
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chainHex }] });
  } catch {
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: chainHex,
          chainName: 'Hedera Testnet',
          nativeCurrency: { name: 'HBAR', symbol: 'HBAR', decimals: 18 },
          rpcUrls: [cfg.rpc],
          blockExplorerUrls: ['https://hashscan.io/testnet'],
        },
      ],
    });
  }
  const wallet = createWalletClient({ chain: hederaTestnet, transport: custom(eth) });
  const [account] = await wallet.requestAddresses();
  if (!account || getAddress(account) !== getAddress(expected)) {
    throw new ApiError({
      es: `La wallet conectada (${account ? shortHex(account) : '—'}) no coincide con la dirección ENS de tu empresa. No se movió dinero.`,
      en: `The connected wallet (${account ? shortHex(account) : '—'}) doesn't match your company's ENS address. No money moved.`,
    });
  }
  return wallet.writeContract({
    account,
    address: cfg.tokenAddress,
    abi: tokenAbi,
    functionName: 'redeem',
    args: [toUnits(amount), bankRef],
    chain: hederaTestnet,
  });
}

function redemptionReceipt(r: RedeemResult, supplier: string, ens: string, address: string): ReceiptData {
  return {
    kind: 'redemption',
    folio: `MS-${r.bankRef}`,
    at: r.at ?? Date.now(),
    amount: r.amount,
    origin: `${supplier} · ${ens} · ${address}`,
    destination: `${r.account} · SPEI`,
    tx: r.burnTx,
    hcs: r.audit,
    bankFolio: r.folio,
  };
}

/** Official settlement receipt (comprobante), copyable as plain text and downloadable. */
function Voucher({ r, supplier, ens, address }: { r: RedeemResult; supplier: string; ens: string; address: string }) {
  const { t, usd, date } = useI18n();
  const [copied, setCopied] = useState(false);
  const rows: [string, string][] = [
    [t('col.voucherAmount'), usd(r.amount)],
    [t('col.voucherAccount'), r.account],
    [t('col.voucherFolio'), r.folio],
    [t('col.voucherRef'), r.bankRef],
    [t('col.voucherBurn'), r.burnTx.txId ?? r.burnTx.hash ?? ''],
    [t('col.voucherDate'), date(r.at ?? Date.now(), true)],
  ];
  const text = `${t('col.voucherTitle')} — ${supplier}\n` + rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  return (
    <div className="rounded-card border border-line bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-dashed border-line px-4 py-3">
        <p className="flex items-center gap-2 font-bold">
          <BadgeCheck className="h-5 w-5 text-success-fg" aria-hidden />
          {t('col.voucherTitle')}
        </p>
        <SimTag />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 py-3 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink/75">{k}</dt>
            <dd className="num text-right font-mono font-semibold [overflow-wrap:anywhere]">
              {k === t('col.voucherBurn') ? (
                <a href={r.burnTx.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  {shortHex(v, 14, 6)}
                </a>
              ) : (
                v
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2">
        <ReceiptButton data={redemptionReceipt(r, supplier, ens, address)} primary />
        <Button
          variant="ghost"
          onClick={() =>
            navigator.clipboard
              ?.writeText(text)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              })
              .catch(() => {})
          }
          icon={copied ? <Check className="h-4 w-4 text-success-fg" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        >
          {copied ? t('col.voucherCopied') : t('col.voucherCopy')}
        </Button>
      </div>
    </div>
  );
}

export interface CollectProfile {
  ens: string;
  address: string;
  displayName?: string | null;
}

export function CollectionsView({ profile, onAddBank }: { profile: CollectProfile; onAddBank: () => void }) {
  const { t, l, usd, num, date } = useI18n();
  const toast = useToast();
  const { sync, record } = useAssistant();
  const { account } = useAccount();
  const payoutBank = account?.banks?.find((b) => b.primary) ?? account?.banks?.[0];
  const payout = payoutBank ? `${bankInfo(payoutBank.bank).name} · ${maskBank(payoutBank)}` : null;
  const [data, setData] = useState<Receipts | null>(null);
  const [err, setErr] = useState<Err | null>(null);
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<'confirm' | 'running' | 'done' | 'error'>('confirm');
  const [steps, setSteps] = useState<StepState[]>(initSteps(STEP_IDS));
  const [runErr, setRunErr] = useState<Err | null>(null);
  const [result, setResult] = useState<RedeemResult | null>(null);
  const [outcome, setOutcome] = useState<NoticeInput | null>(null);
  const hasWallet = typeof window !== 'undefined' && Boolean(window.ethereum);
  const supplierName = data?.supplier.displayName ?? profile.displayName ?? profile.ens;

  const load = useCallback(async () => {
    setSyncing(true);
    try {
      setData(await api<Receipts>(`/api/receipts?name=${encodeURIComponent(profile.ens)}`));
      setErr(null);
      setSyncedAt(Date.now());
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
    } finally {
      setSyncing(false);
    }
  }, [profile.ens]);

  useEffect(() => {
    void load();
    const id = setInterval(load, 5_000);
    const tick = setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      clearInterval(id);
      clearInterval(tick);
    };
  }, [load]);

  useEffect(() => {
    if (!data) return;
    sync({ supplier: { name: supplierName, balance: data.balance, history: data.history } });
    const rc = data.latestReceipt;
    if (rc) record({ type: 'tokensReceived', key: `recv-${rc.tx.hash ?? rc.tx.txId}`, amount: rc.amount });
  }, [data, supplierName, sync, record]);

  const announce = (n: NoticeInput) => {
    toast(n);
    setOutcome(() => n); // wrap: n may be a builder function, not a state updater
  };

  const redeem = async (mode: 'wallet' | 'demo') => {
    if (!data) return;
    setPhase('running');
    setRunErr(null);
    setSteps(initSteps(STEP_IDS));
    const bankRef = newBankRef();
    const tokens = data.balance;
    try {
      let hash: string | undefined;
      if (mode === 'wallet') {
        setSteps((s) => applyStep(s, { type: 'step', step: 'burn', status: 'running' }));
        const cfg = await api<Config>('/api/config');
        hash = await signWithWallet(cfg, data.supplier.address, data.balance, bankRef);
      }
      const r = await streamSteps<RedeemResult>('/api/redemptions', { name: profile.ens, bankRef, mode, hash, payout: payout ?? undefined }, (e) => {
        if (e.type === 'step') setSteps((s) => applyStep(s, e));
      });
      const withDate = { ...r, at: Date.now() };
      setResult(withDate);
      const receipt = redemptionReceipt(withDate, supplierName, profile.ens, profile.address);
      record({ type: 'redeemed', key: `red-${r.bankRef}`, tokens, amount: r.amount, folio: r.folio, account: r.account, tx: r.burnTx, receipt });
      setPhase('done');
      announce((x) => ({
        kind: 'success',
        title: x.t('ok.redeemTitle'),
        body: x.t('ok.redeem', { tokens: x.num(tokens), amount: x.usd(r.amount), account: r.account, folio: r.folio }),
        link: { href: r.burnTx.url, label: x.t('notice.receipt') },
        receipt,
      }));
    } catch (e) {
      const a = e instanceof ApiError ? e : null;
      const message = a?.msg ?? { es: 'La firma se canceló o falló. No se movió dinero.', en: 'Signing was cancelled or failed. No money moved.' };
      setRunErr({ message, detail: a?.detail ?? (e as Error).message });
      setSteps((s) => s.map((x) => (x.status === 'running' ? { ...x, status: 'error' } : x)));
      setPhase('error');
      announce((x) => ({ kind: 'danger', title: x.t('progress.failedTitle'), body: x.l(message) }));
    } finally {
      void load();
    }
  };

  const closeModal = () => {
    if (phase === 'running') return;
    setOpen(false);
    setPhase('confirm');
    setRunErr(null);
  };

  const balance = data?.balance ?? 0;
  const since = syncedAt ? Math.max(0, Math.round((now - syncedAt) / 1000)) : null;

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {outcome && <Notice data={outcome} onDismiss={() => setOutcome(null)} />}

      <section aria-labelledby="col-title" className={`${cardCls} border-l-[6px] border-l-brand-500 p-6 sm:p-8`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-bold text-brand-600">{t('col.eyebrow')}</p>
            <h1 id="col-title" className="text-[28px] font-extrabold leading-tight tracking-[-0.02em] sm:text-4xl">
              {supplierName}
            </h1>
            <p className="font-mono text-sm text-ink/75 [overflow-wrap:anywhere]">{profile.ens}</p>
          </div>
          <div className="shrink-0">
            <NetworkStatus />
          </div>
        </div>
      </section>

      {err && <ErrorNotice message={err.message} detail={err.detail} onRetry={load} />}

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="bal-title" data-tour="collect-balance" className={`${cardCls} flex flex-col gap-4 p-6 sm:p-8`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="bal-title" className="font-semibold">
              {t('col.balance')}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-sm text-ink/75" aria-live="off">
              <RefreshCw className={`h-4 w-4 text-brand-600 ${syncing ? 'animate-spin' : ''}`} aria-hidden />
              {since == null ? t('col.syncing') : t('col.synced', { s: String(since) })}
            </span>
          </div>
          {!data ? (
            <Skeleton className="h-12 w-72" />
          ) : (
            <p className="num text-4xl font-extrabold tracking-[-0.02em] sm:text-5xl" aria-live="polite">
              {num(balance)} <span className="text-2xl font-bold sm:text-3xl">TKN-USD</span>
            </p>
          )}
          {data && balance > 0 && (
            <p className="inline-flex w-fit items-center gap-2 rounded-full bg-lavender px-3 py-1.5 text-sm font-semibold">
              <Banknote className="h-4 w-4 text-brand-600" aria-hidden />
              {t('col.backed', { amount: usd(balance) })}
            </p>
          )}
          {data && balance === 0 && <p className="text-ink/75">{data.history.length ? t('col.allSettled') : t('col.none')}</p>}
          {data?.latestReceipt && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success-line bg-success-bg px-2.5 py-1 text-sm font-semibold">
                <BadgeCheck className="h-4 w-4 text-success-fg" aria-hidden />
                {t('col.verified')}
              </span>
              <span className="text-sm text-ink/75">{t('col.receipt')}:</span>
              <Hash value={data.latestReceipt.tx.txId ?? data.latestReceipt.tx.hash ?? ''} href={data.latestReceipt.tx.url} label={t('col.receipt')} />
            </div>
          )}
          <div className="pt-1">
            <Button
              variant="primary"
              disabled={!data || balance === 0}
              onClick={() => {
                setResult(null);
                setOpen(true);
              }}
              icon={<Landmark className="h-5 w-5" aria-hidden />}
            >
              {t('col.redeem')}
            </Button>
          </div>
        </section>

        <div className="flex flex-col gap-4">
          {result ? (
            <Voucher r={result} supplier={supplierName} ens={profile.ens} address={profile.address} />
          ) : (
            <div className={`${cardCls} flex h-full flex-col justify-center gap-2 p-6 text-sm text-ink/75`}>
              <p className="flex items-center gap-2 font-semibold text-ink">
                <BadgeCheck className="h-5 w-5 text-brand-600" aria-hidden />
                {t('col.voucherTitle')}
              </p>
              <p>{t('col.redeemBody', { tokens: num(balance), amount: usd(balance) })}</p>
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="hist-title" className={`${cardCls} flex flex-col gap-3 p-6`}>
        <h2 id="hist-title" className="text-xl font-extrabold tracking-[-0.02em]">
          {t('col.history')}
        </h2>
        {!data && <Skeleton className="h-24" />}
        {data && data.history.length === 0 && <p className="text-ink/75">{t('col.noHistory')}</p>}
        {data && data.history.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-ink/75">
                  <th scope="col" className="py-2 pr-3 font-semibold">{t('col.date')}</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">{t('col.amount')}</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">{t('col.tx')}</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">{t('col.folio')}</th>
                  <th scope="col" className="py-2 font-semibold">{t('col.status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h) => (
                  <tr key={`${h.tx.hash}-${h.kind}`} className="border-b border-line last:border-0">
                    <td className="num whitespace-nowrap py-2 pr-3">{date(h.timestamp, true)}</td>
                    <td className="num whitespace-nowrap py-2 pr-3 text-right font-semibold">
                      {h.kind === 'redeemed' ? '−' : '+'}
                      {num(h.amount)} TKN-USD
                    </td>
                    <td className="py-2 pr-3">
                      <Hash value={h.tx.txId ?? h.tx.hash ?? ''} href={h.tx.url} label={t('col.tx')} />
                    </td>
                    <td className="py-2 pr-3 font-mono">
                      {h.folio ?? '—'} {h.folio && <SimTag className="ml-1" />}
                    </td>
                    <td className="py-2">
                      <SettlementBadge status={h.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={open} onClose={closeModal} title={t('col.redeemTitle')} locked={phase === 'running'}>
        {phase === 'confirm' ? (
          <div className="flex flex-col gap-4">
            <p className="font-semibold">{t('col.redeemBody', { tokens: num(balance), amount: usd(balance) })}</p>
            {payout ? (
              <div className="flex items-center justify-between gap-2 rounded-card bg-lavender p-4">
                <span className="flex flex-wrap items-center gap-2">
                  <Banknote className="h-5 w-5 text-brand-600" aria-hidden />
                  {t('col.destination')}: <span className="font-semibold">{payout}</span>
                </span>
                <SimTag />
              </div>
            ) : (
              <Notice data={{ kind: 'danger', title: t('bk.needBankTitle'), body: t('bk.needBank') }} />
            )}
            {!payout ? (
              <Button
                variant="primary"
                onClick={() => {
                  setOpen(false);
                  onAddBank();
                }}
              >
                {t('bk.add')}
              </Button>
            ) : (
            <>
            <p className="font-semibold">{t('col.signWith')}</p>
            <div className="flex flex-col gap-2">
              {hasWallet ? (
                <Button variant="primary" onClick={() => redeem('wallet')} icon={<Wallet className="h-5 w-5" aria-hidden />}>
                  {t('col.walletSign')}
                </Button>
              ) : (
                <p className="text-sm text-ink/75">{t('col.noWallet')}</p>
              )}
              <Button variant={hasWallet ? 'secondary' : 'primary'} onClick={() => redeem('demo')} icon={<Server className="h-5 w-5" aria-hidden />}>
                {t('col.demoSign')}
              </Button>
              <p className="text-sm text-ink/75">{t('col.demoSignNote')}</p>
            </div>
            </>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <Steps steps={steps} />
            {phase === 'done' && result && <Voucher r={result} supplier={supplierName} ens={profile.ens} address={profile.address} />}
            {phase === 'error' && runErr && <ErrorNotice message={runErr.message} detail={runErr.detail} />}
            {phase !== 'running' && (
              <div className="flex justify-end">
                <Button variant={phase === 'done' ? 'primary' : 'secondary'} onClick={closeModal}>
                  {t('confirm.close')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
