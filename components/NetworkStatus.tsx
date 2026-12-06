'use client';
import { AlertCircle, CheckCircle2, ChevronDown, FlaskConical, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '@/lib/client/i18n';

interface Health {
  hedera: { ok: boolean; block: string | null };
  ens: { ok: boolean };
}

function useHealth() {
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(true);
  const check = useCallback(async () => {
    setChecking(true);
    try {
      const r = await fetch('/api/health', { cache: 'no-store' });
      setHealth((await r.json()) as Health);
    } catch {
      setHealth({ hedera: { ok: false, block: null }, ens: { ok: false } });
    } finally {
      setChecking(false);
    }
  }, []);
  useEffect(() => {
    void check();
    const id = setInterval(check, 20_000);
    return () => clearInterval(id);
  }, [check]);
  return { health, checking, check };
}

/** Discreet "Network status" popover: Hedera, ENS and which parts are simulated. */
export function NetworkStatus() {
  const { t } = useI18n();
  const { health, checking, check } = useHealth();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const allOk = Boolean(health?.hedera.ok && health?.ens.ok);
  const pending = !health && checking;

  const Row = ({ label, ok }: { label: string; ok?: boolean }) => (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="font-medium">{label}</span>
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
        {ok ? (
          <CheckCircle2 className="h-4 w-4 text-success-fg" aria-hidden />
        ) : (
          <AlertCircle className="h-4 w-4 text-danger-fg" aria-hidden />
        )}
        {ok ? t('net.online') : t('net.offline')}
      </span>
    </li>
  );

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-white px-3 text-sm font-semibold text-ink hover:border-brand-500"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin text-progress-fg" aria-hidden />
        ) : allOk ? (
          <CheckCircle2 className="h-4 w-4 text-success-fg" aria-hidden />
        ) : (
          <AlertCircle className="h-4 w-4 text-danger-fg" aria-hidden />
        )}
        {pending ? t('net.checking') : allOk ? t('net.allOk') : t('net.someDown')}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={t('net.title')}
          className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-white p-4 text-ink shadow-lg"
        >
          <p className="text-sm font-bold">{t('net.title')}</p>
          <ul className="mt-1 divide-y divide-line">
            <Row label={t('net.hedera')} ok={health?.hedera.ok} />
            <Row label={t('net.ens')} ok={health?.ens.ok} />
          </ul>
          <div className="mt-2 flex items-start gap-2 rounded-ctl bg-lavender p-3 text-sm">
            <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <p>
              <span className="font-semibold">{t('net.simulated')}:</span> {t('net.simulatedList')}
            </p>
          </div>
          <button
            type="button"
            onClick={check}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-ctl px-3 text-sm font-semibold hover:bg-lavender"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} aria-hidden />
            {t('net.retry')}
          </button>
        </div>
      )}
    </div>
  );
}
