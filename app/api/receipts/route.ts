import { jsonError, UserError } from '@/lib/server/errors';
import { resolveSupplier } from '@/lib/server/ens';
import { supplierActivity } from '@/lib/server/supplier';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const maxDuration = 30;

/** Supplier balance + on-chain receipts (mirror node) + settlement history. */
export async function GET(req: Request) {
  try {
    const name = new URL(req.url).searchParams.get('name') ?? '';
    const res = await resolveSupplier(name);
    if (!res.valid || !res.address) {
      throw new UserError(res.error ?? { es: 'Proveedor sin dirección Hedera en ENS.', en: 'Supplier has no Hedera address in ENS.' });
    }
    const activity = await supplierActivity(res.address);
    return Response.json({ supplier: res, ...activity }, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
