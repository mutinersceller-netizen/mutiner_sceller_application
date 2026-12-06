import { jsonError } from '@/lib/server/errors';
import { resetDemo } from '@/lib/server/demo';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const maxDuration = 90;

/** Demo only: returns the shared treasury to its starting state. */
export async function POST() {
  try {
    return Response.json(await resetDemo());
  } catch (err) {
    return jsonError(err, {
      es: 'No se pudo reiniciar la demo. Reintenta en un momento.',
      en: 'The demo could not be reset. Try again in a moment.',
    });
  }
}
