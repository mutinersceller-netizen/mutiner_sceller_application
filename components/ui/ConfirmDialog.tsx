'use client';
import { AlertCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useI18n } from '@/lib/client/i18n';
import { Modal } from './Modal';
import { Button } from './primitives';

/** Preventive confirmation for destructive actions. Optionally asks to type a word. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  typeToConfirm,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  typeToConfirm?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [typed, setTyped] = useState('');
  const ok = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm.toUpperCase();
  return (
    <Modal open={open} onClose={() => { setTyped(''); onClose(); }} title={title}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-card border border-danger-line bg-danger-bg p-4">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger-fg" aria-hidden />
          <div className="text-[15px]">{body}</div>
        </div>
        {typeToConfirm && (
          <label className="flex flex-col gap-2">
            <span className="font-semibold">{t('cf.type', { word: typeToConfirm })}</span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className="min-h-12 rounded-ctl border border-line bg-white px-4 font-mono text-base"
            />
          </label>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={() => { setTyped(''); onClose(); }}>
            {t('confirm.cancel')}
          </Button>
          <button
            type="button"
            disabled={!ok}
            onClick={() => {
              setTyped('');
              onConfirm();
            }}
            className="inline-flex min-h-11 items-center justify-center rounded-ctl bg-danger-fg px-5 text-[15px] font-semibold text-white hover:bg-[#B91C1C] focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
