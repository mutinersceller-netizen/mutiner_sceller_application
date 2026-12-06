import { resolveSupplier } from '@/lib/server/ens';
import { jsonError } from '@/lib/server/errors';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const name = new URL(req.url).searchParams.get('name') ?? '';
    return Response.json(await resolveSupplier(name), { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
