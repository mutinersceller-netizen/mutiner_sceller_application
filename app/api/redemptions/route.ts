import { z } from 'zod';
import { ndjson } from '@/lib/server/stream';
import { redeem } from '@/lib/server/supplier';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const maxDuration = 120;

const Body = z.object({
  name: z.string().min(3).max(255),
  bankRef: z.string().min(4).max(64),
  mode: z.enum(['demo', 'wallet']),
  hash: z.string().optional(),
  /** Masked label of the user's primary bank account (bank leg is simulated). */
  payout: z.string().max(80).optional(),
});

/** Streams: burn → verify (mirror, Redeemed event) → bank (simulated) → settled (HCS). */
export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  return ndjson(async (emit) => redeem(Body.parse(raw), emit));
}
