'use client';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileEdit,
  FlaskConical,
  Hourglass,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { shortHex } from '@/lib/chain';
import { useI18n, type MsgKey } from '@/lib/client/i18n';
import type { InvoiceStatus, L10n, ProposalStatus, SettlementRow } from '@/lib/types';
import type { ReceiptData } from '@/lib/client/receipt';
import { ReceiptButton } from '../receipt/ReceiptButton';

// ---------------------------------------------------------------- Card surface
export const cardCls = 'rounded-card border border-line bg-white';

// ---------------------------------------------------------------- Button
type Variant = 'primary' | 'secondary' | 'ghost';
export function Button({
  variant = 'secondary',
  loading,
  icon,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; icon?: ReactNode }) {
  // Primary: white on #5A52E8 = 5.5:1, hover #4F46E5 = 6.3:1 (WCAG AA for normal text).
  const styles: Record<Variant, string> = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700 font-semibold px-5',
    secondary: 'border border-line bg-white text-ink hover:border-brand-500 hover:bg-lavender font-semibold px-4',
    ghost: 'text-ink hover:bg-lavender font-medium px-3',
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-ctl text-[15px] transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Simulated tag (neutral, not semantic)
export function SimTag({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-lavender px-2 py-0.5 text-xs font-semibold text-ink ${className}`}>
      <FlaskConical className="h-3.5 w-3.5 text-brand-500" aria-hidden />
      {t('sim')}
    </span>
  );
}

// ---------------------------------------------------------------- Status badges: icon + text, semantic colors only for states
type Tone = 'success' | 'danger' | 'progress' | 'pending' | 'neutral';
const toneCls: Record<Tone, string> = {
  success: 'border-success-line bg-success-bg',
  danger: 'border-danger-line bg-danger-bg',
  progress: 'border-transparent bg-progress-bg',
  pending: 'border-transparent bg-lavender',
  neutral: 'border-line bg-canvas',
};
const toneIcon: Record<Tone, ReactNode> = {
  success: <CheckCircle2 className="h-4 w-4 text-success-fg" aria-hidden />,
  danger: <AlertCircle className="h-4 w-4 text-danger-fg" aria-hidden />,
  progress: <Loader2 className="h-4 w-4 animate-spin text-progress-fg" aria-hidden />,
  pending: <Clock className="h-4 w-4 text-brand-600" aria-hidden />,
  neutral: <Info className="h-4 w-4 text-ink" aria-hidden />,
};

function Badge({ tone, icon, children }: { tone: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold text-ink ${toneCls[tone]}`}>
      {icon ?? toneIcon[tone]}
      {children}
    </span>
  );
}

const proposalTone: Record<ProposalStatus, { tone: Tone; icon?: ReactNode }> = {
  draft: { tone: 'neutral', icon: <FileEdit className="h-4 w-4" aria-hidden /> },
  validated: { tone: 'neutral', icon: <ShieldCheck className="h-4 w-4" aria-hidden /> },
  pending: { tone: 'pending' },
  approved: { tone: 'progress' },
  executed: { tone: 'success' },
  blocked: { tone: 'danger' },
  rejected: { tone: 'neutral', icon: <Ban className="h-4 w-4" aria-hidden /> },
  expired: { tone: 'neutral', icon: <Hourglass className="h-4 w-4" aria-hidden /> },
  failed: { tone: 'danger' },
};

export function ProposalBadge({ status }: { status: ProposalStatus }) {
  const { t } = useI18n();
  const m = proposalTone[status];
  return (
    <Badge tone={m.tone} icon={m.icon}>
      {t(`ps.${status}` as MsgKey)}
    </Badge>
  );
}

export function InvoiceBadge({ status }: { status: InvoiceStatus }) {
  const { t } = useI18n();
  const tone: Tone = status === 'pending' ? 'pending' : status === 'blocked' ? 'danger' : 'success';
  return <Badge tone={tone}>{t(`is.${status}` as MsgKey)}</Badge>;
}

export function SettlementBadge({ status }: { status: SettlementRow['status'] }) {
  const { t } = useI18n();
  const tone: Tone = status === 'settled' ? 'success' : status === 'processing' ? 'progress' : 'neutral';
  return (
    <Badge tone={tone} icon={status === 'received' ? <Check className="h-4 w-4" aria-hidden /> : undefined}>
      {t(`st.${status}` as MsgKey)}
    </Badge>
  );
}

export function GovernanceBadge() {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-lavender px-3 py-1.5 text-sm font-semibold text-ink">
      <ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden />
      {t('hero.governance')}
    </span>
  );
}

// ---------------------------------------------------------------- Notice: persistent banner (success / danger / progress / info)
export type NoticeKind = 'success' | 'danger' | 'progress' | 'info';
export interface NoticeData {
  kind: NoticeKind;
  title: string;
  body?: string;
  detail?: string;
  link?: { href: string; label: string };
  /** Shows a "Download receipt" button for key operations. */
  receipt?: ReceiptData;
}

/** Notices may be built at render time, so they re-translate when the language switches. */
export type I18nFns = Pick<ReturnType<typeof useI18n>, 't' | 'l' | 'usd' | 'num' | 'date'>;
export type NoticeInput = NoticeData | ((x: I18nFns) => NoticeData);
export function resolveNotice(n: NoticeInput, x: I18nFns): NoticeData {
  return typeof n === 'function' ? n(x) : n;
}

const noticeCls: Record<NoticeKind, string> = {
  success: 'border-success-line bg-success-bg',
  danger: 'border-danger-line bg-danger-bg',
  progress: 'border-transparent bg-progress-bg',
  info: 'border-transparent bg-lavender',
};
const noticeIcon: Record<NoticeKind, ReactNode> = {
  success: <CheckCircle2 className="h-6 w-6 shrink-0 text-success-fg" aria-hidden />,
  danger: <AlertCircle className="h-6 w-6 shrink-0 text-danger-fg" aria-hidden />,
  progress: <Loader2 className="h-6 w-6 shrink-0 animate-spin text-progress-fg" aria-hidden />,
  info: <Info className="h-6 w-6 shrink-0 text-brand-600" aria-hidden />,
};

/** Text stays in deep indigo for 4.5:1; the semantic color lives in icon, border and surface. */
export function Notice({
  data: input,
  onDismiss,
  onRetry,
  className = '',
}: {
  data: NoticeInput;
  onDismiss?: () => void;
  onRetry?: () => void;
  className?: string;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const data = resolveNotice(input, i18n);
  return (
    <div
      role={data.kind === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-card border p-4 text-ink sm:p-5 ${noticeCls[data.kind]} ${className}`}
    >
      {noticeIcon[data.kind]}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-bold">{data.title}</p>
        {data.body && <p className="text-[15px]">{data.body}</p>}
        {data.detail && (
          <details className="text-sm">
            <summary className="cursor-pointer">{t('progress.detail')}</summary>
            <code className="break-all font-mono text-xs">{data.detail}</code>
          </details>
        )}
        {(data.link || onRetry || data.receipt) && (
          <div className="mt-1 flex flex-wrap gap-2">
            {data.link && (
              <a
                href={data.link.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1 font-semibold text-ink underline underline-offset-4"
              >
                {data.link.label}
                <ExternalLink className="h-4 w-4" aria-hidden />
              </a>
            )}
            {data.receipt && <ReceiptButton data={data.receipt} />}
            {onRetry && (
              <Button onClick={onRetry} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
                {t('common.retry')}
              </Button>
            )}
          </div>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl hover:bg-white/70"
          aria-label={t('notice.dismiss')}
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** Convenience for API errors. */
export function ErrorNotice({ message, detail, onRetry }: { message: L10n; detail?: string; onRetry?: () => void }) {
  const { t, l } = useI18n();
  return <Notice data={{ kind: 'danger', title: t('err.title'), body: l(message), detail }} onRetry={onRetry} />;
}

// ---------------------------------------------------------------- Hash / address
export function Hash({ value, href, label }: { value: string; href?: string; label?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-0.5 text-ink">
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1 font-mono text-sm underline underline-offset-4"
          aria-label={`${label ?? ''} ${value}`.trim()}
          title={value}
        >
          {shortHex(value, 8, 4)}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      ) : (
        <span className="font-mono text-sm" title={value}>
          {shortHex(value, 8, 4)}
        </span>
      )}
      <button
        type="button"
        onClick={() => {
          navigator.clipboard
            ?.writeText(value)
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
            .catch(() => {});
        }}
        className="inline-flex h-11 w-11 items-center justify-center rounded-ctl hover:bg-lavender"
        aria-label={`${copied ? t('common.copied') : t('common.copy')} ${value}`}
      >
        {copied ? <Check className="h-4 w-4 text-success-fg" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? t('common.copied') : ''}
      </span>
    </span>
  );
}

// ---------------------------------------------------------------- Skeleton
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-ctl bg-line/70 ${className}`} aria-hidden />;
}
