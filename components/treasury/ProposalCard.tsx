'use client';
import { ExternalLink, Hand, PanelRight, RotateCcw, ShieldCheck, Sparkles, Timer } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import type { L10n, Proposal } from '@/lib/types';
import { Button, ErrorNotice, Notice, ProposalBadge, cardCls, type NoticeInput } from '../ui/primitives';
import { AnalysisDrawer } from './Analysis';
import { useAssistant } from '../assistant/AssistantProvider';
import { ReceiptButton } from '../receipt/ReceiptButton';
import type { ReceiptData } from '@/lib/client/receipt';
import { ApprovalModal } from './ApprovalModal';

function useCountdown(until: number) {
  const [left, setLeft] = useState(() => Math.max(0, until - Date.now()));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, until - Date.now())), 1_000);
    return () => clearInterval(id);
  }, [until]);
  const m = Math.floor(left / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  return { left, label: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` };
}

export function ProposalCard({
  proposal,
  liquid,
  origin,
  onChange,
  onRegenerate,
  announce,
}: {
  proposal: Proposal;
  liquid: number | null;
  /** "Company · treasury address", printed on the receipt. */
  origin: string;
  onChange: (p: Proposal) => void;
  onRegenerate: () => void;
  announce: (n: NoticeInput) => void;
}) {
  const { t, l, usd } = useI18n();
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [err, setErr] = useState<{ message: L10n; detail?: string } | null>(null);
  const headingId = useId();
  const { record } = useAssistant();
  const { left, label } = useCountdown(proposal.expiresAt);

  const status = proposal.status === 'pending' && left === 0 ? 'expired' : proposal.status;
  const deposit = proposal.actions.reduce((s, a) => s + a.amount, 0);
  const keep = liquid != null ? Math.max(0, liquid - deposit) : 0;
  const keepAtConfirm = useRef(keep);
  const receiptFor = (p: Proposal): ReceiptData => ({
    kind: 'placement',
    folio: `MS-${p.id}`,
    at: p.executedAt ?? Date.now(),
    amount: p.actions.reduce((s, a) => s + a.amount, 0),
    origin,
    destination: 'SecureVault · Money Market 5.2% APY (Hedera testnet)',
    tx: p.txs.find((x) => x.label === 'deposit')?.ref,
    hcs: p.hcs.execution,
  });

  const reject = async () => {
    setRejecting(true);
    setErr(null);
    try {
      const p = await api<Proposal>(`/api/proposals/${proposal.id}/reject`, { method: 'POST' });
      onChange(p);
      record({ type: 'placementRejected', key: `rej-${p.id}` });
      announce((x) => ({ kind: 'info', title: x.t('ok.rejectTitle'), body: x.t('ok.reject'), link: p.hcs.rejection ? { href: p.hcs.rejection.url, label: x.t('notice.receipt') } : undefined }));
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
    } finally {
      setRejecting(false);
    }
  };

  const refetch = async () => {
    try {
      onChange(await api<Proposal>(`/api/proposals/${proposal.id}`));
    } catch {
      /* keep current view */
    }
  };

  return (
    <article aria-labelledby={headingId} className={`${cardCls} flex flex-col gap-5 p-5 sm:p-7`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-sm font-bold text-brand-600">
          <Sparkles className="h-4 w-4" aria-hidden />
          {t('prop.title')}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ProposalBadge status={status} />
          {status === 'pending' && (
            <span className="num inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-sm font-semibold">
              <Timer className="h-4 w-4 text-brand-600" aria-hidden />
              {t('prop.expiresIn', { time: label })}
            </span>
          )}
        </div>
      </div>

      <h2 id={headingId} className="text-2xl font-extrabold leading-snug tracking-[-0.02em] sm:text-[28px]">
        {status === 'executed' ? t('ok.placementTitle') : l(proposal.summary)}
      </h2>
      {status === 'executed' && (
        <p className="-mt-2 text-lg text-ink/80">{t('ok.placement', { amount: usd(deposit), keep: usd(liquid ?? 0) })}</p>
      )}

      {status !== 'executed' && (
        <p className="inline-flex w-fit items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm font-semibold">
          <Hand className="h-4 w-4 text-brand-600" aria-hidden />
          {t('prop.noMoney')}
        </p>
      )}

      {proposal.error && status !== 'executed' && (
        <Notice
          data={{
            kind: 'danger',
            title: status === 'failed' ? t('progress.failedTitle') : t('ps.blocked'),
            body: l(proposal.error.message),
            detail: proposal.error.detail,
          }}
        />
      )}
      {err && <ErrorNotice message={err.message} detail={err.detail} />}

      <div className="flex flex-wrap items-center gap-3">
        {status === 'pending' && (
          <>
            <Button
              variant="primary"
              onClick={() => {
                keepAtConfirm.current = keep;
                setConfirmOpen(true);
              }}
            >
              {t('prop.approve')}
            </Button>
            <Button onClick={reject} loading={rejecting}>
              {t('prop.reject')}
            </Button>
          </>
        )}
        {status === 'blocked' && (
          <Button onClick={reject} loading={rejecting}>
            {t('prop.reject')}
          </Button>
        )}
        {status === 'executed' && <ReceiptButton data={receiptFor(proposal)} primary />}
        {(status === 'rejected' || status === 'expired' || status === 'failed') && (
          <Button variant="primary" onClick={onRegenerate} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
            {t('prop.new')}
          </Button>
        )}
        <Button variant="ghost" onClick={() => setAnalysisOpen(true)} aria-haspopup="dialog" icon={<PanelRight className="h-4 w-4 text-brand-600" aria-hidden />}>
          {t('prop.analysis')}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-4 text-sm">
        {proposal.hcs.proposal && (
          <a href={proposal.hcs.proposal.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4">
            <ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden />
            {t('prop.viewHcs')}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
        {proposal.txs.map((x) => (
          <a key={x.label} href={x.ref.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-mono underline underline-offset-4">
            {x.label}: {x.ref.txId ?? x.ref.hash?.slice(0, 12)}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        ))}
      </div>

      <AnalysisDrawer proposal={proposal} open={analysisOpen} onClose={() => setAnalysisOpen(false)} />

      <ApprovalModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('confirm.title')}
        proposalId={proposal.id}
        stepIds={['revalidate', 'hcs_approval', 'approve', 'deposit', 'hcs_execution']}
        body={
          <>
            <p className="font-semibold">{t('confirm.body', { amount: usd(deposit), keep: usd(keep) })}</p>
            <p className="text-sm">{t('confirm.real')}</p>
          </>
        }
        onDone={(p) => {
          onChange(p);
          const tx = p.txs.find((x) => x.label === 'deposit')?.ref;
          const kept = keepAtConfirm.current;
          const receipt = receiptFor(p);
          record({ type: 'placementExecuted', key: `exec-${p.id}`, deposit, keep: kept, tx, receipt });
          announce((x) => ({
            kind: 'success',
            title: x.t('ok.placementTitle'),
            body: x.t('ok.placement', { amount: x.usd(deposit), keep: x.usd(kept) }),
            link: tx ? { href: tx.url, label: x.t('notice.receipt') } : undefined,
            receipt,
          }));
        }}
        onError={(message, detail) => {
          void refetch();
          announce((x) => ({ kind: 'danger', title: x.t('progress.failedTitle'), body: x.l(message), detail }));
        }}
      />
    </article>
  );
}
