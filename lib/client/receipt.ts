'use client';
import type { Lang, TxRef } from '@/lib/types';

/** Data for a branded, downloadable receipt. Labels are translated when it is drawn. */
export interface ReceiptData {
  kind: 'placement' | 'tokenPayment' | 'redemption';
  folio: string;
  at: number;
  amount: number;
  origin: string;
  destination: string;
  tx?: TxRef;
  hcs?: TxRef;
  bankFolio?: string;
}

const W = 1240; // A4 at 150 dpi
const H = 1754;
const M = 96;
const INK = '#16193B';
const PURPLE = '#6C63FF';
const LAVENDER = '#EEF0FF';
const LINE = '#E2E8F0';
const EMERALD = '#059669';
const FONT = `'Plus Jakarta Sans Variable','Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif`;
const MONO = `ui-monospace,SFMono-Regular,Menlo,Consolas,monospace`;

const T = {
  es: {
    title: 'Comprobante de operación',
    verified: 'OPERACIÓN VERIFICADA',
    kind: {
      placement: 'Colocación de inversión',
      tokenPayment: 'Pago a proveedor con token ERC20',
      redemption: 'Canje de tokens a transferencia bancaria (fiat)',
    },
    amount: 'Monto',
    folio: 'Folio',
    date: 'Fecha y hora',
    type: 'Tipo de movimiento',
    origin: 'Origen',
    destination: 'Destino',
    backing: 'Respaldo 1:1',
    bankFolio: 'Folio bancario (SPEI)',
    tx: 'Hash de trazabilidad (Hedera testnet)',
    hcs: 'Registro de auditoría (HCS)',
    backingText: {
      placement: 'Este capital respalda hasta {amount} TKN-USD en el banco aliado.',
      tokenPayment: 'Cada TKN-USD está respaldado 1:1 por capital invertido en el banco aliado.',
      redemption: 'Tokens quemados en Hedera y liquidados 1:1 en dólares.',
    },
    footer1: 'Red: Hedera testnet (chain 296). Verifica el hash en hashscan.io/testnet.',
    footer2: 'El banco aliado (SPEI/ACH) y los folios bancarios son simulados en esta versión.',
    generated: 'Generado el {date}',
  },
  en: {
    title: 'Transaction receipt',
    verified: 'VERIFIED TRANSACTION',
    kind: {
      placement: 'Investment placement',
      tokenPayment: 'Supplier payment with ERC20 token',
      redemption: 'Token redemption to bank transfer (fiat)',
    },
    amount: 'Amount',
    folio: 'Receipt no.',
    date: 'Date and time',
    type: 'Transaction type',
    origin: 'From',
    destination: 'To',
    backing: '1:1 backing',
    bankFolio: 'Bank reference (SPEI)',
    tx: 'Traceability hash (Hedera testnet)',
    hcs: 'Audit record (HCS)',
    backingText: {
      placement: 'This capital backs up to {amount} TKN-USD at the partner bank.',
      tokenPayment: 'Each TKN-USD is backed 1:1 by capital invested at the partner bank.',
      redemption: 'Tokens burned on Hedera and settled 1:1 in dollars.',
    },
    footer1: 'Network: Hedera testnet (chain 296). Verify the hash at hashscan.io/testnet.',
    footer2: 'The partner bank (SPEI/ACH) and bank references are simulated in this version.',
    generated: 'Generated on {date}',
  },
};

function money(n: number, lang: Lang, unit: 'USD' | 'TKN-USD') {
  const locale = lang === 'es' ? 'es-MX' : 'en-US';
  const v = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  return unit === 'USD' ? `$${v} USD` : `${v} TKN-USD`;
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Interlocking-rings imagotype, same geometry as the in-app logo (viewBox 40). */
function drawLogo(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / 40;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineWidth = 4;
  c.strokeStyle = INK;
  c.beginPath();
  c.arc(14.5, 21, 9, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = PURPLE;
  c.beginPath();
  c.arc(25.5, 19, 9, 0, Math.PI * 2);
  c.stroke();
  // weave: indigo passes over purple at the lower crossing
  const a0 = Math.atan2(23.97 - 21, 22.99 - 14.5);
  const a1 = Math.atan2(29.04 - 21, 18.54 - 14.5);
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = 7;
  c.beginPath();
  c.arc(14.5, 21, 9, a0, a1);
  c.stroke();
  c.strokeStyle = INK;
  c.lineWidth = 4;
  c.beginPath();
  c.arc(14.5, 21, 9, a0, a1);
  c.stroke();
  c.restore();
}

function wrapMono(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of text) {
    if (c.measureText(cur + ch).width > maxW) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function wrapWords(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (c.measureText(next).width > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

/** Draws the receipt on a canvas (A4 proportions) with the app's brand font. */
export async function renderReceipt(d: ReceiptData, lang: Lang): Promise<HTMLCanvasElement> {
  try {
    await Promise.all([
      document.fonts.load(`800 40px ${FONT}`),
      document.fonts.load(`600 26px ${FONT}`),
      document.fonts.load(`400 24px ${FONT}`),
    ]);
  } catch {
    /* fall back to system fonts */
  }
  const t = T[lang];
  const unit: 'USD' | 'TKN-USD' = d.kind === 'placement' ? 'USD' : 'TKN-USD';
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, W, H);
  c.fillStyle = INK;
  c.fillRect(0, 0, W, 20);
  c.textBaseline = 'alphabetic';
  (c as unknown as { fontVariantNumeric?: string }).fontVariantNumeric = 'tabular-nums';

  // Header: imagotype + brand
  drawLogo(c, M, 78, 76);
  c.fillStyle = INK;
  c.font = `800 42px ${FONT}`;
  c.fillText('Mútiner Sceller', M + 92, 132);

  // Verified stamp
  c.font = `800 22px ${FONT}`;
  const stampW = c.measureText(t.verified).width + 92;
  const sx = W - M - stampW;
  roundRect(c, sx, 88, stampW, 60, 30);
  c.fillStyle = '#ECFDF5';
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#A7F3D0';
  c.stroke();
  c.fillStyle = EMERALD;
  c.beginPath();
  c.arc(sx + 36, 118, 15, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = 3.5;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(sx + 29, 118);
  c.lineTo(sx + 34, 123);
  c.lineTo(sx + 43, 112);
  c.stroke();
  c.fillStyle = EMERALD;
  c.fillText(t.verified, sx + 62, 126);

  // Title
  let y = 250;
  c.fillStyle = INK;
  c.font = `800 54px ${FONT}`;
  c.fillText(t.title, M, y);
  y += 50;
  c.font = `500 28px ${FONT}`;
  c.fillStyle = '#4B4E72';
  c.fillText(t.kind[d.kind], M, y);

  // Amount panel
  y += 44;
  roundRect(c, M, y, W - 2 * M, 170, 24);
  c.fillStyle = LAVENDER;
  c.fill();
  c.fillStyle = PURPLE;
  c.fillRect(M, y + 24, 6, 122);
  c.fillStyle = '#4B4E72';
  c.font = `600 24px ${FONT}`;
  c.fillText(t.amount, M + 40, y + 60);
  c.fillStyle = INK;
  c.font = `800 72px ${FONT}`;
  c.fillText(money(d.amount, lang, unit), M + 40, y + 138);
  if (d.kind !== 'placement') {
    c.font = `600 26px ${FONT}`;
    const eq = `= ${money(d.amount, lang, 'USD')}`;
    c.fillStyle = '#4B4E72';
    c.fillText(eq, W - M - 40 - c.measureText(eq).width, y + 138);
  }
  y += 220;

  // Detail rows
  const locale = lang === 'es' ? 'es-MX' : 'en-US';
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'medium' }).format(new Date(d.at));
  const rows: { label: string; value: string; mono?: boolean }[] = [
    { label: t.folio, value: d.folio, mono: true },
    { label: t.date, value: when },
    { label: t.type, value: t.kind[d.kind] },
    { label: t.origin, value: d.origin },
    { label: t.destination, value: d.destination },
    { label: t.backing, value: t.backingText[d.kind].replace('{amount}', money(d.amount, lang, 'USD').replace(' USD', '').replace('$', '')) },
  ];
  if (d.bankFolio) rows.push({ label: t.bankFolio, value: d.bankFolio, mono: true });
  if (d.tx) rows.push({ label: t.tx, value: d.tx.hash ?? d.tx.txId ?? '', mono: true });
  if (d.tx?.txId && d.tx.hash) rows.push({ label: 'Hedera tx ID', value: d.tx.txId, mono: true });
  if (d.hcs?.txId) rows.push({ label: t.hcs, value: d.hcs.txId, mono: true });

  const labelW = 360;
  const valueX = M + labelW;
  const valueW = W - M - valueX;
  for (const r of rows) {
    c.font = `500 22px ${FONT}`;
    const labelLines = wrapWords(c, r.label, labelW - 28);
    c.font = r.mono ? `500 24px ${MONO}` : `600 26px ${FONT}`;
    const lines = r.mono ? wrapMono(c, r.value, valueW) : wrapWords(c, r.value, valueW);
    const rowH = Math.max(1, lines.length, labelLines.length) * 36 + 28;
    c.strokeStyle = LINE;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(M, y);
    c.lineTo(W - M, y);
    c.stroke();
    c.fillStyle = '#4B4E72';
    c.font = `500 22px ${FONT}`;
    labelLines.forEach((ln, i) => c.fillText(ln, M, y + 44 + i * 36));
    c.fillStyle = INK;
    c.font = r.mono ? `500 24px ${MONO}` : `600 26px ${FONT}`;
    lines.forEach((ln, i) => c.fillText(ln, valueX, y + 44 + i * 36));
    y += rowH;
  }
  c.strokeStyle = LINE;
  c.beginPath();
  c.moveTo(M, y);
  c.lineTo(W - M, y);
  c.stroke();

  // Footer
  const fy = H - 150;
  c.fillStyle = INK;
  c.fillRect(M, fy - 28, 60, 4);
  c.fillStyle = '#4B4E72';
  c.font = `500 21px ${FONT}`;
  c.fillText(t.footer1, M, fy + 10);
  c.fillText(t.footer2, M, fy + 44);
  c.fillText(t.generated.replace('{date}', new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(new Date())), M, fy + 78);
  drawLogo(c, W - M - 44, fy + 30, 44);
  return cv;
}

export function receiptFilename(d: ReceiptData, ext: 'pdf' | 'png') {
  return `Mutiner-Sceller-comprobante-${d.folio.replace(/[^A-Za-z0-9_-]/g, '-')}.${ext}`;
}

export async function receiptPng(cv: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'));
}

/** Real PDF (A4) wrapping the rendered receipt. */
export async function receiptPdf(cv: HTMLCanvasElement, d: ReceiptData, lang: Lang): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${T[lang].title} ${d.folio}`);
  pdf.setAuthor('Mútiner Sceller');
  pdf.setSubject(T[lang].kind[d.kind]);
  pdf.setCreator('Mútiner Sceller');
  const png = await pdf.embedPng(await (await receiptPng(cv)).arrayBuffer());
  const page = pdf.addPage([595.28, 841.89]);
  page.drawImage(png, { x: 0, y: 0, width: 595.28, height: 841.89 });
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

/**
 * Saves a file. Inside claude.ai artifacts it uses the platform's `downloads` capability;
 * elsewhere (Vercel deployment) it uses a normal browser download.
 */
export async function saveFile(filename: string, blob: Blob): Promise<'saved'> {
  const host = (window as unknown as { claude?: { use: (n: string) => Promise<unknown> } }).claude;
  if (host?.use) {
    const dl = (await host.use('downloads')) as { save: (r: { filename: string; data: Blob }) => Promise<unknown> } | null;
    if (dl) {
      await dl.save({ filename, data: blob });
      return 'saved';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
