'use client';
import { CheckCircle2, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import type { L10n } from '@/lib/types';
import { useAccount } from '../account/AccountProvider';
import { Button, ErrorNotice, Notice, Skeleton, cardCls } from '../ui/primitives';
import { CollectionsView, type CollectProfile } from './CollectionsView';

interface Resolution {
  name: string;
  valid: boolean;
  address: string | null;
  displayName: string | null;
  error?: L10n;
}

/**
 * Collections context of the hybrid account: resolves the account's ENS name live.
 * If it does not resolve, the user can set it here without leaving the app.
 */
export function CollectGate({ onAddBank }: { onAddBank: () => void }) {
  const { t } = useI18n();
  const { account, update } = useAccount();
  const ens = account?.ensName ?? '';
  const [res, setRes] = useState<Resolution | null>(null);
  const [err, setErr] = useState<{ message: L10n; detail?: string } | null>(null);
  const [draft, setDraft] = useState(ens);
  const [checking, setChecking] = useState(false);

  const resolve = useCallback(async (name: string) => {
    setChecking(true);
    setErr(null);
    try {
      const r = await api<Resolution>(`/api/ens/resolve?name=${encodeURIComponent(name.trim())}`);
      setRes(r);
      if (!r.valid || !r.address) setErr({ message: r.error ?? { es: 'El nombre no publica una dirección de Hedera.', en: "The name doesn't publish a Hedera address." } });
      return r;
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
      return null;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    setDraft(ens);
    if (ens) void resolve(ens);
  }, [ens, resolve]);

  if (res?.valid && res.address && res.name === ens) {
    const profile: CollectProfile = { ens: res.name, address: res.address, displayName: res.displayName };
    return <CollectionsView profile={profile} onAddBank={onAddBank} />;
  }

  if (checking && !res) {
    return (
      <div className={`${cardCls} flex flex-col gap-4 p-6`}>
        <Notice data={{ kind: 'progress', title: t('onb.resolving') }} />
        <Skeleton className="h-10 w-2/3" />
      </div>
    );
  }

  return (
    <form
      data-tour="collect-gate"
      className={`${cardCls} flex max-w-2xl flex-col gap-4 p-6 sm:p-8`}
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await resolve(draft);
        if (r?.valid && r.address) update((a) => ({ ...a, ensName: r.name }));
      }}
    >
      <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{t('cg.title')}</h1>
      <p className="text-ink/75">{t('cg.body')}</p>
      <label className="flex flex-col gap-2">
        <span className="font-semibold">{t('onb.ens')}</span>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck={false}
          autoCapitalize="none"
          className="min-h-12 rounded-ctl border border-line bg-white px-4 font-mono text-base"
        />
      </label>
      {err && <ErrorNotice message={err.message} detail={err.detail} />}
      {res?.valid && res.address && res.name !== ens && (
        <p role="status" className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-5 w-5 text-success-fg" aria-hidden />
          {res.displayName ?? res.name}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" loading={checking} icon={<Search className="h-5 w-5" aria-hidden />}>
          {t('onb.resolve')}
        </Button>
      </div>
    </form>
  );
}
