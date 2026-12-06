import { jsonError } from '@/lib/server/errors';
import { getProposal } from '@/lib/server/proposals';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const p = await getProposal(id);
    if (!p) return Response.json({ error: { message: { es: 'No encontrada', en: 'Not found' } } }, { status: 404 });
    return Response.json(p);
  } catch (err) {
    return jsonError(err);
  }
}
