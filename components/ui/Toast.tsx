'use client';
import { AlertCircle, CheckCircle2, ExternalLink, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useI18n } from '@/lib/client/i18n';
import { resolveNotice, type NoticeInput } from './primitives';
import { ReceiptButton } from '../receipt/ReceiptButton';

interface ToastItem {
  id: number;
  input: NoticeInput;
}

const Ctx = createContext<(n: NoticeInput) => void>(() => {});

/** Global toasts (top-right on desktop, top on mobile). Announced politely; errors assertively. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const notify = useCallback(
    (n: NoticeInput) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { input: n, id }]);
      const kind = typeof n === 'function' ? undefined : n.kind;
      setTimeout(() => dismiss(id), kind === 'danger' ? 10_000 : 8_000);
    },
    [dismiss],
  );

  return (
    <Ctx.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:inset-x-auto sm:right-4 sm:top-4 sm:items-end">
        {items.map((it) => {
          const x = { ...resolveNotice(it.input, i18n), id: it.id };
          return (
          <div
            key={x.id}
            role={x.kind === 'danger' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-card border bg-white p-4 text-ink shadow-lg ${
              x.kind === 'success' ? 'border-success-line' : x.kind === 'danger' ? 'border-danger-line' : 'border-line'
            }`}
          >
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                x.kind === 'success' ? 'bg-success-bg' : x.kind === 'danger' ? 'bg-danger-bg' : 'bg-lavender'
              }`}
            >
              {x.kind === 'success' ? (
                <CheckCircle2 className="h-5 w-5 text-success-fg" aria-hidden />
              ) : x.kind === 'danger' ? (
                <AlertCircle className="h-5 w-5 text-danger-fg" aria-hidden />
              ) : (
                <Info className="h-5 w-5 text-brand-600" aria-hidden />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{x.title}</p>
              {x.body && <p className="text-sm">{x.body}</p>}
              {x.link && (
                <a
                  href={x.link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4"
                >
                  {x.link.label}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
              {x.receipt && <ReceiptButton data={x.receipt} className="mt-1" />}
            </div>
            <button
              type="button"
              onClick={() => dismiss(x.id)}
              className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl hover:bg-lavender"
              aria-label={t('notice.dismiss')}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  return useContext(Ctx);
}
