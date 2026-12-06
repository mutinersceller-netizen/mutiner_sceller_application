import { jsonError } from '@/lib/server/errors';
import { readTreasuryState } from '@/lib/server/hedera';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const state = await readTreasuryState();
    return Response.json(state, { headers: { 'cache-control': 'private, max-age=5' } });
  } catch (err) {
    return jsonError(err, {
      es: 'No pudimos leer los saldos en Hedera. Nada se movió; reintenta en unos segundos.',
      en: 'We could not read balances on Hedera. Nothing moved; retry in a few seconds.',
    });
  }
}
