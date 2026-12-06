'use client';
import { FileDown, FileImage, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useI18n } from '@/lib/client/i18n';
import { receiptFilename, receiptPdf, receiptPng, renderReceipt, saveFile, type ReceiptData } from '@/lib/client/receipt';
import { Modal } from '../ui/Modal';
import { Button, Notice } from '../ui/primitives';
import { ReceiptCtx } from './context';

/** One receipt viewer for the whole app: preview + PDF/PNG download. */
export function ReceiptProvider({ children }: { children: ReactNode }) {
  const { t, lang } = useI18n();
  const [data, setData] = useState<ReceiptData | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState<'pdf' | 'png' | null>(null);
  const [status, setStatus] = useState<'saved' | 'declined' | 'unavailable' | null>(null);

  useEffect(() => {
    if (!data) return;
    let alive = true;
    setImg(null);
    setStatus(null);
    void renderReceipt(data, lang).then((cv) => {
      if (!alive) return;
      setCanvas(cv);
      setImg(cv.toDataURL('image/png'));
    });
    return () => {
      alive = false;
    };
  }, [data, lang]);

  const download = async (kind: 'pdf' | 'png') => {
    if (!canvas || !data) return;
    setBusy(kind);
    setStatus(null);
    try {
      const blob = kind === 'pdf' ? await receiptPdf(canvas, data, lang) : await receiptPng(canvas);
      await saveFile(receiptFilename(data, kind), blob);
      setStatus('saved');
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setStatus(code === 'declined' ? 'declined' : 'unavailable');
    } finally {
      setBusy(null);
    }
  };

  return (
    <ReceiptCtx.Provider value={useCallback((d: ReceiptData) => setData(d), [])}>
      {children}
      <Modal open={Boolean(data)} onClose={() => setData(null)} title={t('rc.title')}>
        <div className="flex flex-col gap-4">
          <div className="overflow-hidden rounded-ctl border border-line bg-canvas">
            {img ? (
              <img src={img} alt={t('rc.previewAlt')} className="block h-auto w-full" />
            ) : (
              <div className="grid aspect-[1240/1754] place-items-center">
                <Loader2 className="h-6 w-6 animate-spin text-progress-fg" aria-hidden />
              </div>
            )}
          </div>
          {status === 'saved' && <Notice data={{ kind: 'success', title: t('rc.saved') }} />}
          {status === 'declined' && <Notice data={{ kind: 'info', title: t('rc.declined') }} />}
          {status === 'unavailable' && <Notice data={{ kind: 'danger', title: t('rc.unavailable') }} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => download('png')} loading={busy === 'png'} disabled={!img} icon={<FileImage className="h-4 w-4" aria-hidden />}>
              {t('rc.png')}
            </Button>
            <Button variant="primary" onClick={() => download('pdf')} loading={busy === 'pdf'} disabled={!img} icon={<FileDown className="h-4 w-4" aria-hidden />}>
              {t('rc.pdf')}
            </Button>
          </div>
        </div>
      </Modal>
    </ReceiptCtx.Provider>
  );
}

