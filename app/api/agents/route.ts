import type { AgentRole } from '@/lib/types';
import { resolveAgent } from '@/lib/server/ens';
import { jsonError } from '@/lib/server/errors';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROLES: AgentRole[] = ['orchestrator', 'tesorero', 'riesgo', 'pagos'];

/** Live ENS resolution of the four agents (text records). */
export async function GET() {
  try {
    return Response.json(await Promise.all(ROLES.map(resolveAgent)), { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
