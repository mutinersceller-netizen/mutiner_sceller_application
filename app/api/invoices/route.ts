import { z } from 'zod';
import { jsonError } from '@/lib/server/errors';
import { listInvoices } from '@/lib/server/invoices';
import { createInvoiceProposal } from '@/lib/server/proposals';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const maxDuration = 60;

export async function GET() {
  try {
    return Response.json(await listInvoices(), { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}

const Body = z.object({ invoiceId: z.string().min(1).max(32) });

/** Payments agent resolves the supplier in ENS, policy checks run, proposal hash goes to HCS. */
export async function POST(req: Request) {
  try {
    const { invoiceId } = Body.parse(await req.json());
    return Response.json(await createInvoiceProposal(invoiceId));
  } catch (err) {
    return jsonError(err);
  }
}
