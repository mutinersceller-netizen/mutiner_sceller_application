import { approveProposal } from '@/lib/server/proposals';
import { ndjson } from '@/lib/server/stream';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const maxDuration = 120;

/** Human approval (R1). Streams: revalidate → hcs_approval → (approve, deposit | mint) → hcs_execution. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return ndjson((emit) => approveProposal(id, emit));
}
