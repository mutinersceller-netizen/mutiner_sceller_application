import { env } from '@/lib/server/env';
import { jsonError } from '@/lib/server/errors';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public, non-secret configuration for the client (wallet signing, links). */
export async function GET() {
  try {
    return Response.json({
      chainId: 296,
      rpc: env.hederaRpc,
      tokenAddress: env.token,
      vaultAddress: env.vault,
      usdcAddress: env.usdc,
      topicId: env.topicId,
      ensParent: env.ensParent,
    });
  } catch (err) {
    return jsonError(err);
  }
}
