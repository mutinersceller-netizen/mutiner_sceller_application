import { hashscanTx } from '@/lib/chain';
import type { AuditEntry } from '@/lib/types';
import { env } from '@/lib/server/env';
import { jsonError } from '@/lib/server/errors';
import { mirrorTxIdFromInitial, topicMessages } from '@/lib/server/mirror';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Latest HCS audit messages, read from the mirror node. */
export async function GET() {
  try {
    const msgs = await topicMessages(env.topicId, 30);
    const entries: AuditEntry[] = msgs.map((m) => {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(Buffer.from(m.message, 'base64').toString('utf8'));
      } catch {
        /* non-JSON message */
      }
      const txId = mirrorTxIdFromInitial(m.chunk_info?.initial_transaction_id);
      return {
        seq: m.sequence_number,
        consensusAt: Math.round(Number(m.consensus_timestamp) * 1000),
        kind: typeof body.kind === 'string' ? body.kind : 'unknown',
        agent: typeof body.agent === 'string' ? body.agent : undefined,
        proposalId: typeof body.id === 'string' ? body.id : undefined,
        hash: typeof body.hash === 'string' ? body.hash : undefined,
        url: hashscanTx(txId ?? m.consensus_timestamp),
      };
    });
    return Response.json({ topicId: env.topicId, entries }, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
