import 'server-only';
import { ACCEPTS_FIAT, ACCEPTS_TOKEN } from '@/lib/chain';
import type { InvoiceStatus, InvoiceView, L10n, TxRef } from '@/lib/types';
import { resolveSupplier, suppliersParent } from './ens';
import { store } from './store';

/**
 * Incoming invoices are SIMULATED sample data (the spec's "factura de entrada").
 * Only label, amount and due offset live here — the supplier's address and payment
 * preference are always read live from ENS.
 */
export const SAMPLE_INVOICES = [
  { id: 'INV-1042', label: 'logistica', fallbackName: 'Logística Express S.A.', amount: 15_000, dueInDays: 30 },
  { id: 'INV-1043', label: 'suministros', fallbackName: 'Suministros Industriales', amount: 40_000, dueInDays: 7 },
  { id: 'INV-1044', label: 'consultoria', fallbackName: 'Consultoría Tech', amount: 10_000, dueInDays: 15 },
] as const;

export type SampleInvoice = (typeof SAMPLE_INVOICES)[number];

export interface InvoiceRecord {
  status: InvoiceStatus;
  blockedReason?: L10n;
  tx?: TxRef;
  folio?: string;
  proposalId?: string;
  updatedAt: number;
}

const DAY = 86_400_000;

/** Due dates are anchored to the first time the demo ran, so float days count down realistically. */
async function anchor(): Promise<number> {
  const a = await store.get<number>('invoices:anchor');
  if (a) return a;
  const now = Date.now();
  await store.set('invoices:anchor', now);
  return now;
}

export function findInvoice(id: string): SampleInvoice | undefined {
  return SAMPLE_INVOICES.find((i) => i.id === id);
}

export function invoiceEns(inv: SampleInvoice): string {
  return `${inv.label}.${suppliersParent()}`;
}

export async function getInvoiceRecord(id: string): Promise<InvoiceRecord> {
  return (await store.get<InvoiceRecord>(`invoice:${id}`)) ?? { status: 'pending', updatedAt: 0 };
}

export async function setInvoiceRecord(id: string, rec: Omit<InvoiceRecord, 'updatedAt'>) {
  await store.set(`invoice:${id}`, { ...rec, updatedAt: Date.now() });
}

export async function invoiceDueDate(inv: SampleInvoice): Promise<number> {
  return (await anchor()) + inv.dueInDays * DAY;
}

export async function buildInvoiceView(inv: SampleInvoice): Promise<InvoiceView> {
  const ens = invoiceEns(inv);
  const [res, rec, due] = await Promise.all([resolveSupplier(ens), getInvoiceRecord(inv.id), invoiceDueDate(inv)]);
  const floatDays = Math.max(0, Math.ceil((due - Date.now()) / DAY));
  const accepts = res.accepts;
  const token = accepts === ACCEPTS_TOKEN && Boolean(res.address);
  const suggestionText: L10n = token
    ? {
        es: `Pago con token ERC20: conserva ${floatDays} días de float y rendimiento.`,
        en: `Pay with ERC20 token: keeps ${floatDays} days of float and yield.`,
      }
    : accepts === ACCEPTS_FIAT
      ? {
          es: 'Pago en cash fiat (regla del proveedor publicada en su ENS).',
          en: "Pay in fiat cash (supplier's rule published in its ENS).",
        }
      : {
          es: 'Pago en fiat: el proveedor no publica una preferencia de token válida en ENS.',
          en: 'Pay in fiat: the supplier publishes no valid token preference in ENS.',
        };
  return {
    id: inv.id,
    supplier: res.displayName || inv.fallbackName,
    ens,
    amount: inv.amount,
    dueDate: due,
    floatDays,
    accepts,
    address: res.address,
    suggestion: token ? 'token' : 'fiat',
    suggestionText,
    ensError: res.valid ? undefined : res.error,
    status: rec.status,
    blockedReason: rec.blockedReason,
    tx: rec.tx,
    folio: rec.folio,
    proposalId: rec.proposalId,
    paidAt: rec.status === 'paid_token' || rec.status === 'paid_fiat' ? rec.updatedAt : undefined,
  };
}

export async function listInvoices(): Promise<InvoiceView[]> {
  return Promise.all(SAMPLE_INVOICES.map(buildInvoiceView));
}
