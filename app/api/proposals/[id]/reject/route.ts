import { jsonError } from '@/lib/server/errors';
import { rejectProposal } from '@/lib/server/proposals';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return Response.json(await rejectProposal(id));
  } catch (err) {
    return jsonError(err);
  }
}
