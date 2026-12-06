'use client';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useI18n, type MsgKey } from '@/lib/client/i18n';
import { hashscanTopic, shortHex } from '@/lib/chain';
import type { AuditEntry, L10n } from '@/lib/types';
import { Drawer } from './ui/Drawer';
import { ErrorNotice, Skeleton } from './ui/primitives';

const KINDS = ['proposal', 'approval', 'rejection', 'execution', 'failure', 'expiry', 'fiat_payment', 'redemption'];

/** Audit drawer with the latest HCS messages, read from the mirror node. */
export function AuditPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, date } = useI18n();
  const [data, setData] = useState<{ topicId: string; entries: AuditEntry[] } | null>(null);
  const [err, setErr] = useState<{ message: L10n; detail?: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      setData(await api('/api/audit'));
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t('audit.title')}
      subtitle={t('audit.sub')}
      closeLabel={t('audit.close')}
      backLabel={t('nav.back')}
      actions={
        <button
          type="button"
          onClick={load}
          className="inline-flex h-11 w-11 items-center justify-center rounded-ctl hover:bg-lavender"
          aria-label={t('audit.refresh')}
        >
          <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} aria-hidden />
        </button>
      }
    >
      {data && (
        <a
          href={hashscanTopic(data.topicId)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4"
        >
          {t('audit.topic')}: <span className="font-mono">{data.topicId}</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}
      {err && <ErrorNotice message={err.message} detail={err.detail} onRetry={load} />}
      {!data && !err && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      )}
      {data?.entries.length === 0 && <p>{t('audit.empty')}</p>}
      <ol className="relative flex flex-col gap-3 border-l-2 border-lavender pl-4">
        {data?.entries.map((e) => (
          <li key={e.seq} className="relative rounded-ctl border border-line bg-white p-3">
            <span aria-hidden className="absolute -left-[23px] top-4 h-3 w-3 rounded-full border-2 border-white bg-brand-500" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                {t(`kind.${KINDS.includes(e.kind) ? e.kind : 'unknown'}` as MsgKey)}
                <span className="ml-1 font-mono text-xs font-normal text-ink/70">#{e.seq}</span>
              </span>
              <time className="num text-sm text-ink/75" dateTime={new Date(e.consensusAt).toISOString()}>
                {date(e.consensusAt, true)}
              </time>
            </div>
            {e.agent && <p className="break-all font-mono text-sm">{e.agent}</p>}
            {e.proposalId && <p className="font-mono text-sm">{e.proposalId}</p>}
            {e.hash && <p className="font-mono text-xs text-ink/75">sha256 {shortHex(e.hash, 10, 6)}</p>}
            <a
              href={e.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4"
            >
              {t('audit.view')}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          </li>
        ))}
      </ol>
    </Drawer>
  );
}
