import 'server-only';
import { AccountId, Client, PrivateKey, TopicMessageSubmitTransaction } from '@hashgraph/sdk';
import { hashscanTx, toMirrorTxId } from '@/lib/chain';
import type { TxRef } from '@/lib/types';
import { env } from './env';

export type AuditKind =
  | 'proposal'
  | 'approval'
  | 'rejection'
  | 'execution'
  | 'failure'
  | 'expiry'
  | 'fiat_payment'
  | 'redemption';

/** Compact audit message (< 1 KB). Full proposals live in Redis; only their hash goes on-chain. */
export interface AuditMessage {
  v: 1;
  kind: AuditKind;
  agent: string;
  id: string;
  hash?: string;
  tx?: string;
  amount?: number;
  ref?: string;
  ts: number;
}

let _client: Client | undefined;
function client(): Client {
  if (_client) return _client;
  const raw = env.operatorKeyRaw.replace(/^0x/, '');
  const key = raw.length > 64 ? PrivateKey.fromStringDer(raw) : PrivateKey.fromStringECDSA(raw);
  _client = Client.forTestnet().setOperator(AccountId.fromString(env.operatorId), key);
  return _client;
}

export async function publishAudit(msg: Omit<AuditMessage, 'v' | 'ts'>): Promise<TxRef> {
  const body = JSON.stringify({ v: 1, ...msg, ts: Date.now() } satisfies AuditMessage);
  if (Buffer.byteLength(body) > 1000) throw new Error('Audit message exceeds 1 KB');
  const tx = await new TopicMessageSubmitTransaction({ topicId: env.topicId, message: body }).execute(client());
  await tx.getReceipt(client());
  const txId = toMirrorTxId(tx.transactionId.toString());
  return { txId, url: hashscanTx(txId) };
}
