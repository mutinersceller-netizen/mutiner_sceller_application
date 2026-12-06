'use client';
import { ArrowLeft } from 'lucide-react';
import { useI18n } from '@/lib/client/i18n';

/** Consistent "← Back" placed top-left of the content area, above the section title. */
export function BackButton({ onClick, label, className = '' }: { onClick: () => void; label?: string; className?: string }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-keyshortcuts="Alt+ArrowLeft"
      title={`${label ?? t('nav.back')} (Alt + ←)`}
      className={`-ml-2 inline-flex min-h-11 min-w-11 items-center gap-2 self-start rounded-ctl px-2 text-[15px] font-semibold text-ink hover:bg-lavender focus-visible:ring-2 focus-visible:ring-brand-500 ${className}`}
    >
      <ArrowLeft className="h-5 w-5 text-brand-600" aria-hidden />
      {label ?? t('nav.back')}
    </button>
  );
}
