import 'server-only';
import {
  createPublicClient,
  createWalletClient,
  http,
  type Address,
  type Hash,
  type Hex,
  type PublicClient,
} from 'viem';
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';
import { hederaTestnet, tokenAbi, usdcAbi, vaultAbi, fromUnits, APY_BPS, hashscanTx } from '@/lib/chain';
import type { TreasuryState, TxRef } from '@/lib/types';
import { env } from './env';
import { waitForMirrorTx } from './mirror';
import { store } from './store';

const chain = () => ({ ...hederaTestnet, rpcUrls: { default: { http: [env.hederaRpc] } } });

let _public: PublicClient | undefined;
export function hederaPublic(): PublicClient {
  if (!_public) {
    _public = createPublicClient({ chain: chain(), transport: http(env.hederaRpc, { timeout: 20_000 }) }) as PublicClient;
  }
  return _public;
}

export function operatorAccount(): PrivateKeyAccount {
  return privateKeyToAccount(env.operatorKey);
}

export function hederaWallet(account: PrivateKeyAccount = operatorAccount()) {
  return createWalletClient({ account, chain: chain(), transport: http(env.hederaRpc, { timeout: 30_000 }) });
}

/** Treasury address = the operator's EVM address (holds the TREASURY role). */
export function treasuryAddress(): Address {
  return operatorAccount().address;
}

let cache: { at: number; value: TreasuryState } | undefined;

export async function readTreasuryState(opts: { fresh?: boolean } = {}): Promise<TreasuryState> {
  if (!opts.fresh && cache && Date.now() - cache.at < 5_000) return cache.value;
  const client = hederaPublic();
  const treasury = treasuryAddress();
  const [usdc, principal, accrued, backing, supply, block, fiat] = await Promise.all([
    client.readContract({ address: env.usdc, abi: usdcAbi, functionName: 'balanceOf', args: [treasury] }),
    client.readContract({ address: env.vault, abi: vaultAbi, functionName: 'principal' }),
    client.readContract({ address: env.vault, abi: vaultAbi, functionName: 'accrued' }),
    client.readContract({ address: env.vault, abi: vaultAbi, functionName: 'backing' }),
    client.readContract({ address: env.token, abi: tokenAbi, functionName: 'totalSupply' }),
    client.getBlockNumber(),
    store.get<number>('fiat:total'),
  ]);
  const liquidOnchain = fromUnits(usdc);
  const fiatSimulated = fiat ?? 0;
  const value: TreasuryState = {
    treasury,
    liquidOnchain,
    fiatSimulated,
    liquid: Math.max(0, liquidOnchain - fiatSimulated),
    principal: fromUnits(principal),
    accrued: fromUnits(accrued),
    backing: fromUnits(backing),
    tokenSupply: fromUnits(supply),
    apyBps: APY_BPS,
    block: block.toString(),
    readAt: Date.now(),
  };
  cache = { at: Date.now(), value };
  return value;
}

export function invalidateTreasuryCache() {
  cache = undefined;
}

/**
 * Wait for an EVM transaction: receipt from JSON-RPC, then the Hedera transaction id from the
 * mirror node (this is the "Confirmando en Hedera…" step). Throws if the transaction reverted.
 */
export async function confirmEvmTx(hash: Hash): Promise<TxRef> {
  const receipt = await hederaPublic().waitForTransactionReceipt({ hash, timeout: 60_000, pollingInterval: 1_000 });
  if (receipt.status !== 'success') throw new Error(`Transaction ${hash} reverted on Hedera`);
  const mirror = await waitForMirrorTx(hash);
  return { hash, txId: mirror?.txId, url: hashscanTx(mirror?.txId ?? hash) };
}

export type { Hex };
