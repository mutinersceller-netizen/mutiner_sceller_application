// Client-safe chain constants, ABIs and unit helpers.
import { defineChain, parseAbi } from 'viem';

export const HEDERA_CHAIN_ID = 296;
/** ENSIP-11 coin type for EVM chain 296: 0x80000000 | 296. */
export const HEDERA_COIN_TYPE = 2147483944n;
export const MIRROR_BASE = 'https://testnet.mirrornode.hedera.com/api/v1';
export const HASHSCAN_BASE = 'https://hashscan.io/testnet';
export const ACCEPTS_TOKEN = 'TKN-USD@296';
export const ACCEPTS_FIAT = 'FIAT';
export const TOKEN_SYMBOL = 'TKN-USD';
export const APY_BPS = 520;

export const hederaTestnet = defineChain({
  id: HEDERA_CHAIN_ID,
  name: 'Hedera Testnet',
  nativeCurrency: { name: 'HBAR', symbol: 'HBAR', decimals: 18 },
  rpcUrls: { default: { http: ['https://testnet.hashio.io/api'] } },
  blockExplorers: { default: { name: 'HashScan', url: HASHSCAN_BASE } },
  testnet: true,
});

export const tokenAbi = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'function mintFor(address to, uint256 amount)',
  'function redeem(uint256 amount, string bankRef)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
  'event Redeemed(address indexed from, uint256 amount, string bankRef)',
  'error InsufficientBacking(uint256 requestedSupply, uint256 backing)',
  'error InvalidBankRef()',
]);

export const vaultAbi = parseAbi([
  'function principal() view returns (uint256)',
  'function accrued() view returns (uint256)',
  'function backing() view returns (uint256)',
  'function deposit(uint256 amount)',
  'function withdraw(uint256 amount)',
  'event Deposited(address indexed by, uint256 amount, uint256 newPrincipal)',
  'event Withdrawn(address indexed by, uint256 amount, uint256 newPrincipal)',
  'error ZeroAmount()',
  'error ExceedsPrincipal(uint256 requested, uint256 principal)',
  'error WouldUnbackToken(uint256 remaining, uint256 outstanding)',
]);

export const usdcAbi = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);

/** USD (number, ≤2 decimals) → 6-decimal units. */
export function toUnits(usd: number): bigint {
  return BigInt(Math.round(usd * 100)) * 10_000n;
}
/** 6-decimal units → USD number. */
export function fromUnits(units: bigint): number {
  return Number(units) / 1e6;
}

export function hashscanTx(id: string): string {
  return `${HASHSCAN_BASE}/transaction/${id}`;
}
export function hashscanAccount(addr: string): string {
  return `${HASHSCAN_BASE}/account/${addr}`;
}
export function hashscanContract(addr: string): string {
  return `${HASHSCAN_BASE}/contract/${addr}`;
}
export function hashscanTopic(topicId: string): string {
  return `${HASHSCAN_BASE}/topic/${topicId}`;
}

/** "0.0.123@1700000000.000000123" → "0.0.123-1700000000-000000123" */
export function toMirrorTxId(sdkTxId: string): string {
  const [acct, ts] = sdkTxId.split('@');
  if (!ts) return sdkTxId;
  const [s, n] = ts.split('.');
  return `${acct}-${s}-${(n ?? '0').padStart(9, '0')}`;
}

export function shortHex(v: string, head = 6, tail = 4): string {
  if (v.length <= head + tail + 1) return v;
  return `${v.slice(0, head)}…${v.slice(-tail)}`;
}
