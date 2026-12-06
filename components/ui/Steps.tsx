'use client';
import { AlertCircle, CheckCircle2, Circle, ExternalLink, Loader2 } from 'lucide-react';
import { useI18n, type MsgKey } from '@/lib/client/i18n';
import { shortHex } from '@/lib/chain';
import type { L10n, StepEvent, TxRef } from '@/lib/types';

export interface StepState {
  id: string;
  status: 'idle' | 'running' | 'done' | 'error';
  tx?: TxRef;
  message?: L10n;
}

export function initSteps(ids: string[]): StepState[] {
  return ids.map((id) => ({ id, status: 'idle' }));
}

export function applyStep(steps: StepState[], e: StepEvent): StepState[] {
  return steps.map((s) => (s.id === e.step ? { ...s, status: e.status, tx: e.tx ?? s.tx, message: e.message } : s));
}

/**
 * Animated progress card: "Paso n de N · <label>", a progress bar and the full step list
 * with on-chain receipts. The current step is announced via aria-live.
 */
export function Steps({ steps }: { steps: StepState[] }) {
  const { t, l } = useI18n();
  const total = steps.length;
  const done = steps.filter((s) => s.status === 'done').length;
  const runningIdx = steps.findIndex((s) => s.status === 'running');
  const failed = steps.some((s) => s.status === 'error');
  const finished = done === total;
  const current = runningIdx >= 0 ? steps[runningIdx] : undefined;
  const n = runningIdx >= 0 ? runningIdx + 1 : Math.min(done + (failed ? 1 : 0), total) || 1;
  const pct = Math.round(((done + (current ? 0.5 : 0)) / total) * 100);

  const tone = failed ? 'bg-danger-bg' : finished ? 'bg-success-bg' : 'bg-progress-bg';
  const bar = failed ? 'bg-danger-fg' : finished ? 'bg-success-fg' : 'bg-progress-fg';

  return (
    <div className="flex flex-col gap-4">
      <div className={`flex flex-col gap-3 rounded-card p-4 ${tone}`}>
        <div className="flex items-center gap-3">
          {failed ? (
            <AlertCircle className="h-6 w-6 shrink-0 text-danger-fg" aria-hidden />
          ) : finished ? (
            <CheckCircle2 className="h-6 w-6 shrink-0 text-success-fg" aria-hidden />
          ) : (
            <Loader2 className="h-6 w-6 shrink-0 animate-spin text-progress-fg" aria-hidden />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink/80">
              {failed ? t('progress.failedTitle') : finished ? t('progress.doneTitle') : t('progress.title')} ·{' '}
              {t('progress.step', { n: String(finished ? total : n), total: String(total) })}
            </p>
            <p className="font-bold text-ink" aria-live="polite">
              {current
                ? `${n}/${total} ${t(`steps.${current.id}` as MsgKey)}…`
                : finished
                  ? `${total}/${total} ${t(`steps.${steps[total - 1]!.id}` as MsgKey)}`
                  : failed
                    ? t(`steps.${steps.find((s) => s.status === 'error')!.id}` as MsgKey)
                    : ''}
            </p>
          </div>
        </div>
        <div
          className="relative h-2 overflow-hidden rounded-full bg-white"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={finished ? 100 : pct}
          aria-label={t('progress.title')}
        >
          <div className={`h-full rounded-full transition-all duration-500 ${bar}`} style={{ width: `${finished ? 100 : pct}%` }} />
          {current && <div className="absolute inset-y-0 left-0 w-1/3 animate-indeterminate bg-white/40" aria-hidden />}
        </div>
        {current && <p className="text-sm text-ink/80">{t('progress.wait')}</p>}
      </div>

      <ol className="flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={s.id} className="flex items-start gap-3">
            <span className="mt-0.5">
              {s.status === 'done' && <CheckCircle2 className="h-5 w-5 text-success-fg" aria-hidden />}
              {s.status === 'running' && <Loader2 className="h-5 w-5 animate-spin text-progress-fg" aria-hidden />}
              {s.status === 'error' && <AlertCircle className="h-5 w-5 text-danger-fg" aria-hidden />}
              {s.status === 'idle' && <Circle className="h-5 w-5 text-line" aria-hidden />}
            </span>
            <div className="flex min-w-0 flex-col">
              <span className={s.status === 'idle' ? 'text-ink/60' : 'font-semibold'}>
                {i + 1}. {t(`steps.${s.id}` as MsgKey)}
              </span>
              {s.tx && (
                <a
                  href={s.tx.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 font-mono text-sm text-ink underline underline-offset-4"
                >
                  {t('progress.receipt')}: {shortHex(s.tx.txId ?? s.tx.hash ?? '', 12, 6)}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
              {s.status === 'error' && s.message && <span className="text-sm">{l(s.message)}</span>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
