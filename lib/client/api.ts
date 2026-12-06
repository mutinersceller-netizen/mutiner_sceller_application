'use client';
import type { L10n, StreamEvent } from '@/lib/types';

export class ApiError extends Error {
  constructor(
    public msg: L10n,
    public detail?: string,
  ) {
    super(msg.en);
  }
}

const NETWORK: L10n = {
  es: 'No pudimos contactar al servidor. Revisa tu conexión y reintenta. No se movió dinero.',
  en: 'We could not reach the server. Check your connection and retry. No money moved.',
};

export async function api<T>(url: string, init?: { method?: 'GET' | 'POST'; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init?.method ?? 'GET',
      headers: init?.body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
  } catch (e) {
    throw new ApiError(NETWORK, (e as Error).message);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = json?.error;
    throw new ApiError(err?.message ?? NETWORK, err?.detail ?? `HTTP ${res.status}`);
  }
  return json as T;
}

/** POSTs and consumes an NDJSON stream of step events. Resolves with the final result. */
export async function streamSteps<T>(url: string, body: unknown, onEvent: (e: StreamEvent) => void): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
  } catch (e) {
    throw new ApiError(NETWORK, (e as Error).message);
  }
  if (!res.body) throw new ApiError(NETWORK, `HTTP ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let result: T | undefined;
  let failure: ApiError | undefined;
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const e = JSON.parse(line) as StreamEvent;
      onEvent(e);
      if (e.type === 'result') result = e.data as T;
      if (e.type === 'error') failure = new ApiError(e.message, e.detail);
    }
    if (done) break;
  }
  if (failure) throw failure;
  if (result === undefined) throw new ApiError(NETWORK, 'stream ended without result');
  return result;
}
