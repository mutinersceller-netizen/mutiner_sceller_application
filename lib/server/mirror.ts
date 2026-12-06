import 'server-only';
import { MIRROR_BASE } from '@/lib/chain';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mirrorGet<T>(path: string): Promise<T | null> {
  const url = path.startsWith('http') ? path : `${MIRROR_BASE}${path.startsWith('/api/v1') ? path.slice(7) : path}`;
  const res = await fetch(url, { cache: 'no-store', headers: { accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Mirror node ${res.status} for ${path}`);
  return (await res.json()) as T;
}

interface ContractResult {
  timestamp: string;
  result: string;
  error_message?: string | null;
  hash: string;
}
interface TransactionsResponse {
  transactions: { transaction_id: string; consensus_timestamp: string; result: string }[];
}

/** Hedera transaction id for a consensus timestamp (e.g. from a contract log). */
export async function txIdAtTimestamp(ts: string): Promise<string | undefined> {
  const r = await mirrorGet<TransactionsResponse>(`/transactions?timestamp=${ts}`);
  return r?.transactions?.[0]?.transaction_id;
}

/** Polls the mirror node until an EVM transaction is indexed (usually 3–6 s). */
export async function waitForMirrorTx(
  hash: string,
  timeoutMs = 25_000,
): Promise<{ txId?: string; timestamp: string; result: string } | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await mirrorGet<ContractResult>(`/contracts/results/${hash}`);
      if (r?.timestamp) {
        const txId = await txIdAtTimestamp(r.timestamp);
        return { txId, timestamp: r.timestamp, result: r.result };
      }
    } catch {
      /* keep polling */
    }
    await sleep(1_500);
  }
  return null;
}

export interface MirrorLog {
  address: string;
  data: string;
  topics: string[];
  timestamp: string;
  transaction_hash: string;
  block_number: number;
}

/** Recent logs of a contract (newest first). Filtering is done by the caller. */
export async function contractLogs(contract: string, maxPages = 4): Promise<MirrorLog[]> {
  const out: MirrorLog[] = [];
  let next: string | null = `/contracts/${contract}/results/logs?order=desc&limit=100`;
  type Page = { logs: MirrorLog[]; links?: { next?: string | null } };
  for (let i = 0; i < maxPages && next; i++) {
    const url: string = next;
    const page: Page | null = await mirrorGet<Page>(url);
    if (!page) break;
    out.push(...page.logs);
    next = page.links?.next ? `${MIRROR_BASE.replace('/api/v1', '')}${page.links.next}` : null;
  }
  return out;
}

export interface TopicMessage {
  consensus_timestamp: string;
  message: string;
  sequence_number: number;
  chunk_info?: { initial_transaction_id?: { account_id: string; transaction_valid_start: string } };
}

export async function topicMessages(topicId: string, limit = 25): Promise<TopicMessage[]> {
  const r = await mirrorGet<{ messages: TopicMessage[] }>(`/topics/${topicId}/messages?order=desc&limit=${limit}`);
  return r?.messages ?? [];
}

export function mirrorTxIdFromInitial(i?: { account_id: string; transaction_valid_start: string }) {
  if (!i) return undefined;
  const [s, n] = i.transaction_valid_start.split('.');
  return `${i.account_id}-${s}-${(n ?? '0').padStart(9, '0')}`;
}
