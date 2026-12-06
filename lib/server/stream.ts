import 'server-only';
import type { StepEvent, StreamEvent } from '@/lib/types';
import { toUserError } from './errors';

/** Streams NDJSON events so the UI can show real step-by-step progress. */
export function ndjson<T>(run: (emit: (e: StepEvent) => void) => Promise<T>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StreamEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + '\n'));
      try {
        const data = await run((e) => send(e));
        send({ type: 'result', data });
      } catch (err) {
        const u = toUserError(err);
        send({ type: 'error', message: u.msg, detail: u.detail });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' },
  });
}
