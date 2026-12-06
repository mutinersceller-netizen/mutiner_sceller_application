import { ensHealthy } from '@/lib/server/ens';
import { hederaPublic } from '@/lib/server/hedera';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const [hedera, ens] = await Promise.all([
    hederaPublic()
      .getBlockNumber()
      .then((b) => ({ ok: true, block: b.toString() }))
      .catch(() => ({ ok: false, block: null })),
    ensHealthy().then((ok) => ({ ok })).catch(() => ({ ok: false })),
  ]);
  return Response.json({ hedera, ens, at: Date.now() }, { headers: { 'cache-control': 'no-store' } });
}
