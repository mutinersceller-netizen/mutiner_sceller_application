'use client';
import { Download } from 'lucide-react';
import { useI18n } from '@/lib/client/i18n';
import type { ReceiptData } from '@/lib/client/receipt';
import { useReceipt } from './context';

/** Opens the branded receipt viewer (preview + PDF/PNG download). */
export function ReceiptButton({ data, primary = false, className = '' }: { data: ReceiptData; primary?: boolean; className?: string }) {
  const { t } = useI18n();
  const open = useReceipt();
  return (
    <button
      type="button"
      onClick={() => open(data)}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl px-4 text-[15px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 ${
        primary ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-line bg-white text-ink hover:border-brand-500 hover:bg-lavender'
      } ${className}`}
    >
      <Download className="h-4 w-4" aria-hidden />
      {t('rc.download')}
    </button>
  );
}
