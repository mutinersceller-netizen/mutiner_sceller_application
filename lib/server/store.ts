import 'server-only';
import { Redis } from '@upstash/redis';

/**
 * Persistence for full proposals, invoice states, simulated bank records and memory.
 * Upstash Redis in production. Without Upstash env vars (local dev only) an in-process
 * Map is used and a warning is logged — it does not survive serverless cold starts.
 */
interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ex?: number }): Promise<void>;
  setNx(key: string, value: unknown, ex: number): Promise<boolean>;
  del(key: string): Promise<void>;
  incrByFloat(key: string, by: number): Promise<number>;
  lpush(key: string, value: unknown): Promise<void>;
  lrange<T>(key: string, start: number, stop: number): Promise<T[]>;
}

function upstash(): KV | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const r = new Redis({ url, token });
  return {
    get: <T,>(k: string) => r.get<T>(k),
    set: async (k, v, o) => {
      if (o?.ex) await r.set(k, v, { ex: o.ex });
      else await r.set(k, v);
    },
    setNx: async (k, v, ex) => (await r.set(k, v, { nx: true, ex })) === 'OK',
    del: async (k) => {
      await r.del(k);
    },
    incrByFloat: async (k, by) => Number(await r.incrbyfloat(k, by)),
    lpush: async (k, v) => {
      await r.lpush(k, v);
    },
    lrange: <T,>(k: string, a: number, b: number) => r.lrange<T>(k, a, b),
  };
}

function memory(): KV {
  const g = globalThis as unknown as { __mutinerMem?: Map<string, unknown> };
  const m = (g.__mutinerMem ??= new Map<string, unknown>());
  console.warn('[store] UPSTASH_REDIS_* not set: using in-memory store (local dev only).');
  return {
    get: async <T,>(k: string) => (m.has(k) ? (structuredClone(m.get(k)) as T) : null),
    set: async (k, v) => {
      m.set(k, structuredClone(v));
    },
    setNx: async (k, v) => {
      if (m.has(k)) return false;
      m.set(k, v);
      return true;
    },
    del: async (k) => {
      m.delete(k);
    },
    incrByFloat: async (k, by) => {
      const n = Number(m.get(k) ?? 0) + by;
      m.set(k, n);
      return n;
    },
    lpush: async (k, v) => {
      const arr = (m.get(k) as unknown[]) ?? [];
      m.set(k, [structuredClone(v), ...arr]);
    },
    lrange: async <T,>(k: string, a: number, b: number) => {
      const arr = ((m.get(k) as T[]) ?? []).slice(a, b === -1 ? undefined : b + 1);
      return structuredClone(arr);
    },
  };
}

let _kv: KV | undefined;
function kv(): KV {
  return (_kv ??= upstash() ?? memory());
}

export const store: KV = {
  get: <T,>(k: string) => kv().get<T>(k),
  set: (k, v, o) => kv().set(k, v, o),
  setNx: (k, v, ex) => kv().setNx(k, v, ex),
  del: (k) => kv().del(k),
  incrByFloat: (k, by) => kv().incrByFloat(k, by),
  lpush: (k, v) => kv().lpush(k, v),
  lrange: <T,>(k: string, a: number, b: number) => kv().lrange<T>(k, a, b),
};
