'use client';
import { Activity, Banknote, CheckCircle2, Landmark, TrendingUp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import type { L10n, Proposal, TreasuryState } from '@/lib/types';
import { NetworkStatus } from '../NetworkStatus';
import { useAssistant } from '../assistant/AssistantProvider';
import { useToast } from '../ui/Toast';
import { ErrorNotice, GovernanceBadge, Notice, SimTag, Skeleton, cardCls, type NoticeInput } from '../ui/primitives';
import { shortHex } from '@/lib/chain';
import { InvoiceList } from './InvoiceList';
import { LearningPrompt } from './Memory';
import { ProposalCard } from './ProposalCard';
import { DemoReset } from './DemoReset';

type Err = { message: L10n; detail?: string };

function useTreasuryState() {
  const [state, setState] = useState<TreasuryState | null>(null);
  const [err, setErr] = useState<Err | null>(null);
  const load = useCallback(async () => {
    try {
      setState(await api<TreasuryState>('/api/treasury/state'));
      setErr(null);
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
    }
  }, []);
  useEffect(() => {
    void load();
    const id = setInterval(load, 5_000);
    return () => clearInterval(id);
  }, [load]);
  return { state, err, reload: load };
}

/** Live counter interpolated from the last on-chain accrued() read. */
function useLiveYield(state: TreasuryState | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(id);
  }, []);
  if (!state) return 0;
  const perSec = (state.principal * (state.apyBps / 10_000)) / (365 * 86_400);
  return state.accrued + perSec * Math.max(0, (now - state.readAt) / 1000);
}

function Kpi({
  icon,
  label,
  sub,
  value,
  foot,
  loading,
  live,
}: {
  icon: ReactNode;
  label: string;
  sub?: string;
  value: string;
  foot?: ReactNode;
  loading: boolean;
  live?: boolean;
}) {
  return (
    <div className={`${cardCls} flex flex-col gap-3 p-6`}>
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-ctl bg-lavender">{icon}</span>
        <div className="min-w-0">
          <p className="font-semibold">{label}</p>
          {sub && <p className="text-sm text-ink/75">{sub}</p>}
        </div>
      </div>
      {loading ? (
        <Skeleton className="h-10 w-52" />
      ) : (
        <p className="num text-[28px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[32px]" aria-live={live ? 'off' : 'polite'}>
          {value}
        </p>
      )}
      {foot && <div className="text-sm text-ink/80">{foot}</div>}
    </div>
  );
}

export function TreasuryView({ company, onOpenMemory }: { company: string; onOpenMemory: () => void }) {
  const { t, usd } = useI18n();
  const toast = useToast();
  const assistant = useAssistant();
  const { state, err, reload } = useTreasuryState();
  const liveYield = useLiveYield(state);

  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [last, setLast] = useState<Proposal | null>(null);
  const [propLoading, setPropLoading] = useState(true);
  const [propErr, setPropErr] = useState<Err | null>(null);
  const [outcome, setOutcome] = useState<NoticeInput | null>(null);
  const started = useRef(false);

  /** Every user-visible outcome: a toast plus a persistent banner until dismissed. */
  const announce = useCallback(
    (n: NoticeInput) => {
      toast(n);
      setOutcome(() => n); // wrap: n may be a builder function, not a state updater
    },
    [toast],
  );

  const loadProposal = useCallback(async () => {
    setPropLoading(true);
    setPropErr(null);
    try {
      const r = await api<{ proposal: Proposal | null; last: Proposal | null }>('/api/proposals/placement', { method: 'POST' });
      setProposal(r.proposal);
      setLast(r.last);
    } catch (e) {
      const a = e as ApiError;
      setPropErr({ message: a.msg, detail: a.detail });
    } finally {
      setPropLoading(false);
    }
  }, []);

  useEffect(() => {
    // React strict mode mounts twice in dev; the server also de-duplicates.
    if (started.current) return;
    started.current = true;
    void loadProposal();
  }, [loadProposal]);

  // Keep the assistant's view of the app current, and report proactive detections.
  const { sync, record } = assistant;
  useEffect(() => {
    if (state) sync({ treasury: state });
  }, [state, sync]);
  const hasState = state != null;
  useEffect(() => {
    if (!proposal || !state) return;
    const deposit = proposal.actions.reduce((s, a) => s + a.amount, 0);
    sync({ proposal: { status: proposal.status, deposit, keep: state.liquid - deposit } });
    if (proposal.status === 'pending') record({ type: 'opportunity', key: `opp-${proposal.id}`, deposit, keep: state.liquid - deposit });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposal?.id, proposal?.status, hasState]);

  const dailyYield = state ? (state.principal * (state.apyBps / 10_000)) / 365 : 0;
  const shown = proposal ?? last;
  const working = (state?.principal ?? 0) > 0 && !proposal;

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {outcome && <Notice data={outcome} onDismiss={() => setOutcome(null)} />}

      <div data-tour="overview" className="flex flex-col gap-6 sm:gap-8">
      <section aria-labelledby="tr-title" className={`${cardCls} border-l-[6px] border-l-brand-500 p-6 sm:p-8`}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex max-w-3xl flex-col gap-2">
            <p className="text-sm font-bold text-brand-600">{t('hero.eyebrow')}</p>
            <h1 id="tr-title" className="text-[28px] font-extrabold leading-[1.1] tracking-[-0.02em] [text-wrap:balance] sm:text-4xl">
              {working ? t('hero.titleDone') : t('hero.title')}
            </h1>
            <p className="text-lg text-ink/75">{company}</p>
            <div className="mt-2">
              <GovernanceBadge />
            </div>
          </div>
          <div className="shrink-0">
            <NetworkStatus />
          </div>
        </div>
      </section>

      {err && <ErrorNotice message={err.message} detail={err.detail} onRetry={reload} />}

      <section aria-label={t('kpi.liquid')} className="grid gap-4 sm:gap-6 md:grid-cols-3">
        <Kpi
          icon={<Banknote className="h-5 w-5 text-brand-600" aria-hidden />}
          label={t('kpi.liquid')}
          value={state ? usd(state.liquid) : ''}
          loading={!state}
          foot={
            state && state.fiatSimulated > 0 ? (
              <span className="flex flex-wrap items-center gap-2">
                {t('kpi.fiatNote', { amount: usd(state.fiatSimulated) })}
                <SimTag />
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-brand-600" aria-hidden />
                {t('kpi.onchain')}
              </span>
            )
          }
        />
        <Kpi
          icon={<Landmark className="h-5 w-5 text-brand-600" aria-hidden />}
          label={t('kpi.invested')}
          sub={t('kpi.investedSub')}
          value={state ? usd(state.principal) : ''}
          loading={!state}
          foot={
            state && state.tokenSupply > 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-success-fg" aria-hidden />
                {t('kpi.stillInvested')}
              </span>
            ) : undefined
          }
        />
        <Kpi
          icon={<TrendingUp className="h-5 w-5 text-brand-600" aria-hidden />}
          label={t('kpi.yield')}
          sub={t('kpi.float')}
          value={state ? `+${usd(liveYield, liveYield > 0 ? 4 : 2)}` : ''}
          loading={!state}
          live
          foot={
            <span className="flex flex-wrap items-center gap-2">
              <span className="num font-semibold">{t('kpi.perDay', { amount: `+${usd(dailyYield)}` })}</span>
              <SimTag />
              <span className="sr-only">{t('kpi.simYield')}</span>
            </span>
          }
        />
      </section>
      </div>

      {propLoading && (
        <div role="status" className={`${cardCls} flex flex-col gap-4 p-6`}>
          <Notice data={{ kind: 'progress', title: t('prop.analyzing') }} />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-11 w-72" />
        </div>
      )}
      {!propLoading && propErr && <ErrorNotice message={propErr.message} detail={propErr.detail} onRetry={loadProposal} />}
      {!propLoading && !propErr && shown && (
        <ProposalCard
          proposal={shown}
          liquid={state?.liquid ?? null}
          origin={`${company} · ${state ? shortHex(state.treasury) : ''}`}
          announce={announce}
          onChange={(p) => {
            if (p.status === 'executed') {
              setLast(p);
              setProposal(null);
            } else setProposal(p);
            void reload();
          }}
          onRegenerate={loadProposal}
        />
      )}
      {!propLoading && !propErr && !shown && <Notice data={{ kind: 'info', title: t('prop.nothing') }} />}

      <InvoiceList treasury={state} company={company} onPaid={reload} announce={announce} />
      <LearningPrompt onOpenMemory={onOpenMemory} />
      <DemoReset />
    </div>
  );
}
