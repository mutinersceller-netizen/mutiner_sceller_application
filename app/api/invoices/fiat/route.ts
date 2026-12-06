import { z } from 'zod';
import { jsonError } from '@/lib/server/errors';
import { payInvoiceFiat } from '@/lib/server/supplier';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Body = z.object({ invoiceId: z.string().min(1).max(32) });

/** Simulated bank order. Audited on HCS. */
export async function POST(req: Request) {
  try {
    const { invoiceId } = Body.parse(await req.json());
    return Response.json(await payInvoiceFiat(invoiceId));
  } catch (err) {
    return jsonError(err);
  }
}
