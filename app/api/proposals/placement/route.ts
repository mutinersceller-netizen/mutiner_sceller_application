import { jsonError } from '@/lib/server/errors';
import { createPlacementProposal } from '@/lib/server/proposals';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const maxDuration = 60;

/** Reads real balances, runs Treasurer + Risk + Payments + Orchestrator, stores the proposal and logs its hash on HCS. */
export async function POST() {
  try {
    return Response.json(await createPlacementProposal());
  } catch (err) {
    return jsonError(err, {
      es: 'Los agentes no pudieron preparar la propuesta. No se movió dinero; puedes reintentar.',
      en: 'The agents could not prepare the proposal. No money moved; you can retry.',
    });
  }
}
