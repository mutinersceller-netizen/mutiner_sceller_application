'use client';
import { AtSign, CalendarClock, CheckCircle2, Coins, ExternalLink, Landmark, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import type { InvoiceView, L10n, Proposal, TreasuryState, TxRef } from '@/lib/types';
import { Modal } from '../ui/Modal';
import { Button, ErrorNotice, Hash, InvoiceBadge, Notice, SimTag, Skeleton, cardCls, type NoticeInput } from '../ui/primitives';
import { ApprovalModal } from './ApprovalModal';
import { useAssistant } from '../assistant/AssistantProvider';
import { ReceiptButton } from '../receipt/ReceiptButton';
import type { ReceiptData } from '@/lib/client/receipt';
import { shortHex } from '@/lib/chain';

type Err = { message: L10n; detail?: string };

export function InvoiceList({
  treasury,
  company,
  onPaid,
  announce,
}: {
  treasury: TreasuryState | null;
  company: string;
  onPaid: () => void;
  announce: (n: NoticeInput) => void;
}) {
  const { t, l, usd, num, date } = useI18n();
  const [items, setItems] = useState<InvoiceView[] | null>(null);
  const [err, setErr] = useState<Err | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rowErr, setRowErr] = useState<Record<string, Err | undefined>>({});
  const [tokenFlow, setTokenFlow] = useState<{ inv: InvoiceView; proposal: Proposal } | null>(null);
  const [fiatFlow, setFiatFlow] = useState<InvoiceView | null>(null);
  const { sync, record } = useAssistant();
  const [fiatState, setFiatState] = useState<{ running: boolean; err?: Err }>({ running: false });

  const tokenReceipt = (inv: InvoiceView, tx?: TxRef, at?: number, folio?: string): ReceiptData => ({
    kind: 'tokenPayment',
    folio: folio ?? `MS-${inv.proposalId ?? inv.id}`,
    at: at ?? Date.now(),
    amount: inv.amount,
    origin: `${company} · ${treasury ? shortHex(treasury.treasury) : 'TKN-USD'}`,
    destination: `${inv.supplier} · ${inv.ens}${inv.address ? ` · ${inv.address}` : ''}`,
    tx,
  });

  const load = useCallback(async () => {
    try {
      setItems(await api<InvoiceView[]>('/api/invoices'));
      setErr(null);
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (items) sync({ invoices: items });
  }, [items, sync]);

  const payToken = async (inv: InvoiceView) => {
    setBusy(inv.id);
    setRowErr((r) => ({ ...r, [inv.id]: undefined }));
    try {
      const p = await api<Proposal>('/api/invoices', { method: 'POST', body: { invoiceId: inv.id } });
      if (p.status === 'pending') setTokenFlow({ inv, proposal: p });
      else {
        await load(); // blocked by policy: the card explains why
        if (p.error) {
          const reason = p.error.message;
          announce((x) => ({ kind: 'danger', title: x.t('ps.blocked'), body: x.l(reason) }));
          record({ type: 'blocked', key: `blk-${p.id}`, reason });
        }
      }
    } catch (e) {
      const a = e as ApiError;
      setRowErr((r) => ({ ...r, [inv.id]: { message: a.msg, detail: a.detail } }));
    } finally {
      setBusy(null);
    }
  };

  const insufficient = fiatFlow && treasury ? fiatFlow.amount > treasury.liquid : false;

  const payFiat = async () => {
    if (!fiatFlow) return;
    const ff = fiatFlow;
    if (insufficient && treasury) {
      const available = treasury.liquid;
      announce((x) => ({
        kind: 'danger',
        title: x.t('err.fiatFundsTitle'),
        body: `${x.t('err.fiatFunds', { amount: x.usd(ff.amount), available: x.usd(available) })} ${x.t('err.fiatFundsFix')}`,
      }));
      return;
    }
    setFiatState({ running: true });
    try {
      const r = await api<{ folio: string; audit: TxRef }>('/api/invoices/fiat', { method: 'POST', body: { invoiceId: fiatFlow.id } });
      record({ type: 'fiatPaid', key: `fiat-${fiatFlow.id}`, supplier: fiatFlow.supplier, amount: fiatFlow.amount, folio: r.folio, tx: r.audit });
      announce((x) => ({
        kind: 'success',
        title: x.t('ok.fiatTitle'),
        body: x.t('ok.fiat', { amount: x.usd(ff.amount), supplier: ff.supplier, folio: r.folio }),
        link: { href: r.audit.url, label: x.t('notice.receipt') },
      }));
      setFiatFlow(null);
      setFiatState({ running: false });
      onPaid();
      void load();
    } catch (e) {
      const a = e as ApiError;
      setFiatState({ running: false, err: { message: a.msg, detail: a.detail } });
    }
  };

  return (
    <section aria-labelledby="inv-title" data-tour="invoices" className="flex flex-col gap-4">
      <div>
        <h2 id="inv-title" className="text-2xl font-extrabold tracking-[-0.02em]">
          {t('inv.title')}
        </h2>
        <p className="text-ink/75">{t('inv.sub')}</p>
      </div>
      {err && <ErrorNotice message={err.message} detail={err.detail} onRetry={load} />}
      {!items && !err && (
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-80" />
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        {items?.map((inv) => {
          const paid = inv.status === 'paid_token' || inv.status === 'paid_fiat';
          const re = rowErr[inv.id];
          return (
            <article key={inv.id} className={`${cardCls} flex flex-col gap-4 p-6`}>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-ink/75">{inv.id}</span>
                  <InvoiceBadge status={inv.status} />
                </div>
                <h3 className="text-lg font-bold leading-snug">{inv.supplier}</h3>
                <p className="num text-[28px] font-extrabold leading-none tracking-[-0.02em]">{usd(inv.amount)}</p>
              </div>
              <dl className="flex flex-col gap-2 text-sm">
                <div className="flex items-start gap-2">
                  <AtSign className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <dt className="sr-only">ENS</dt>
                  <dd className="min-w-0 font-mono text-[13px] [overflow-wrap:anywhere]">{inv.ens}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <Coins className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <dt>{t('inv.accepts')}:</dt>
                  <dd className="font-mono font-semibold">{inv.accepts ?? '—'}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <dt className="sr-only">{t('inv.due', { date: '' })}</dt>
                  <dd className="num">
                    {t('inv.due', { date: date(inv.dueDate) })} · {t('inv.float', { n: String(inv.floatDays) })}
                  </dd>
                </div>
              </dl>
              <span className="inline-flex items-center gap-2 text-xs text-ink/75">
                <SimTag /> {t('inv.sample')}
              </span>
              {inv.ensError && <ErrorNotice message={inv.ensError} />}
              {!paid && (
                <div className="rounded-ctl bg-lavender p-3 text-sm">
                  <p className="flex items-center gap-1.5 font-bold">
                    <Sparkles className="h-4 w-4 text-brand-600" aria-hidden />
                    {t('inv.suggestion')}
                  </p>
                  <p className="mt-0.5">{l(inv.suggestionText)}</p>
                </div>
              )}
              {inv.status === 'blocked' && inv.blockedReason && (
                <Notice data={{ kind: 'danger', title: t('ps.blocked'), body: l(inv.blockedReason) }} />
              )}
              {re && <ErrorNotice message={re.message} detail={re.detail} />}
              {inv.status === 'paid_token' && (
                <div className="flex flex-col gap-1 rounded-ctl border border-success-line bg-success-bg p-3 text-sm">
                  {treasury && (
                    <p className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success-fg" aria-hidden />
                      {t('inv.capitalIntact', { amount: usd(treasury.principal) })}
                    </p>
                  )}
                  {inv.tx && <Hash value={inv.tx.txId ?? inv.tx.hash ?? ''} href={inv.tx.url} label={t('col.receipt')} />}
                  <ReceiptButton data={tokenReceipt(inv, inv.tx, inv.paidAt)} className="self-start" />
                </div>
              )}
              {inv.status === 'paid_fiat' && (
                <div className="flex flex-col gap-1 rounded-ctl border border-success-line bg-success-bg p-3 text-sm">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success-fg" aria-hidden />
                    {t('inv.folio', { folio: inv.folio ?? '' })}
                  </p>
                  {inv.tx && (
                    <a href={inv.tx.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4">
                      {t('prop.viewHcs')} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  )}
                </div>
              )}
              {!paid && (
                <div className="mt-auto pt-1">
                  {inv.suggestion === 'token' ? (
                    <Button
                      variant="primary"
                      className="w-full"
                      loading={busy === inv.id}
                      onClick={() => payToken(inv)}
                      icon={<Coins className="h-5 w-5" aria-hidden />}
                    >
                      {busy === inv.id ? t('inv.preparing') : t('inv.payToken')}
                    </Button>
                  ) : (
                    <Button
                      className="w-full"
                      onClick={() => {
                        setFiatState({ running: false });
                        setFiatFlow(inv);
                      }}
                      icon={<Landmark className="h-4 w-4" aria-hidden />}
                    >
                      {t('inv.payFiat')}
                    </Button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {tokenFlow && (
        <ApprovalModal
          open
          onClose={() => {
            setTokenFlow(null);
            void load();
          }}
          title={t('inv.confirmTokenTitle')}
          proposalId={tokenFlow.proposal.id}
          stepIds={['revalidate', 'hcs_approval', 'mint', 'hcs_execution']}
          body={
            <>
              <p className="font-semibold">
                {t('inv.confirmToken', {
                  amount: num(tokenFlow.inv.amount),
                  ens: tokenFlow.proposal.recipient?.ens ?? tokenFlow.inv.ens,
                })}
              </p>
              {tokenFlow.proposal.recipient && (
                <div className="text-sm">
                  <p>{t('inv.destination')}</p>
                  <Hash value={tokenFlow.proposal.recipient.address} />
                </div>
              )}
              <p className="text-sm">{t('inv.confirmTokenKeep')}</p>
            </>
          }
          onDone={(p) => {
            const tx = p.txs.find((x) => x.label === 'mint')?.ref;
            const inv = tokenFlow.inv;
            const invested = treasury?.principal ?? 0;
            const receipt = { ...tokenReceipt({ ...inv, address: p.recipient?.address ?? inv.address }, tx, p.executedAt, `MS-${p.id}`), hcs: p.hcs.execution };
            record({ type: 'tokenPaid', key: `tok-${p.id}`, supplier: inv.supplier, amount: inv.amount, invested, tx, receipt });
            announce((x) => ({
              kind: 'success',
              title: x.t('ok.tokenTitle'),
              body: x.t('ok.token', {
                supplier: inv.supplier,
                amount: x.num(inv.amount),
                invested: x.usd(invested),
              }),
              link: tx ? { href: tx.url, label: x.t('notice.receipt') } : undefined,
              receipt,
            }));
            void load();
            onPaid();
          }}
          onError={(message, detail) => announce((x) => ({ kind: 'danger', title: x.t('progress.failedTitle'), body: x.l(message), detail }))}
        />
      )}

      <Modal open={Boolean(fiatFlow)} onClose={() => setFiatFlow(null)} title={t('inv.confirmFiatTitle')} locked={fiatState.running}>
        {fiatFlow && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-card bg-lavender p-4">
              <p className="font-semibold">{t('inv.confirmFiat', { amount: usd(fiatFlow.amount), supplier: fiatFlow.supplier })}</p>
              <SimTag className="self-start" />
            </div>
            {insufficient && treasury && (
              <Notice
                data={{
                  kind: 'danger',
                  title: t('err.fiatFundsTitle'),
                  body: `${t('err.fiatFunds', { amount: usd(fiatFlow.amount), available: usd(treasury.liquid) })} ${t('err.fiatFundsFix')}`,
                }}
              />
            )}
            {fiatState.err && <ErrorNotice message={fiatState.err.message} detail={fiatState.err.detail} />}
            {fiatState.running && <Notice data={{ kind: 'progress', title: t('steps.bank') }} />}
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="ghost" onClick={() => setFiatFlow(null)} disabled={fiatState.running}>
                {t('confirm.cancel')}
              </Button>
              <Button variant="primary" onClick={payFiat} loading={fiatState.running} disabled={insufficient}>
                {t('confirm.go')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
