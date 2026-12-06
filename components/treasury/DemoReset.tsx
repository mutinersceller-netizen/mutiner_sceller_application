'use client';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useI18n } from '@/lib/client/i18n';
import type { L10n } from '@/lib/types';
import { Button, ErrorNotice, Notice, cardCls } from '../ui/primitives';

/** Demo only: returns the shared treasury to its starting point for the next visitor. */
export function DemoReset() {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ message: L10n; detail?: string } | null>(null);

  async function reset() {
    setBusy(true);
    setErr(null);
    try {
      await api('/api/demo/reset', { method: 'POST' });
      window.location.reload();
    } catch (e) {
      const a = e as ApiError;
      setErr({ message: a.msg, detail: a.detail });
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <section aria-labelledby="demo-reset-title" className={`${cardCls} flex flex-col gap-4 p-6`}>
      <div className="flex flex-col gap-1">
        <h2 id="demo-reset-title" className="text-lg font-bold">
          {t('demo.resetTitle')}
        </h2>
        <p className="text-ink/75">{t('demo.resetBody')}</p>
      </div>
      {busy && <Notice data={{ kind: 'progress', title: t('demo.resetting') }} />}
      {err && <ErrorNotice message={err.message} detail={err.detail} />}
      {!busy && !confirming && (
        <div>
          <Button onClick={() => setConfirming(true)} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
            {t('demo.resetButton')}
          </Button>
        </div>
      )}
      {!busy && confirming && (
        <div className="flex flex-col gap-3">
          <p className="font-semibold">{t('demo.resetConfirm')}</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={reset} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
              {t('demo.resetYes')}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              {t('demo.resetCancel')}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
