import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { createPublicClient, createWalletClient, http, type Abi, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { AccountId, Client, PrivateKey } from '@hashgraph/sdk';
import { hederaTestnet } from '../lib/chain';

loadEnv({ path: '.env.local' });
loadEnv();

export function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`✗ Missing ${name} in .env.local`);
    process.exit(1);
  }
  return v;
}

export function ecdsa(raw: string): Hex {
  const k = raw.trim().replace(/^0x/, '');
  return `0x${k.length > 64 ? k.slice(-64) : k}` as Hex;
}

export const rpc = () => process.env.HEDERA_RPC?.trim() || 'https://testnet.hashio.io/api';
export const chain = () => ({ ...hederaTestnet, rpcUrls: { default: { http: [rpc()] } } });

export function hedera() {
  const account = privateKeyToAccount(ecdsa(need('HEDERA_OPERATOR_KEY')));
  const publicClient = createPublicClient({ chain: chain(), transport: http(rpc(), { timeout: 60_000 }) });
  const wallet = createWalletClient({ account, chain: chain(), transport: http(rpc(), { timeout: 60_000 }) });
  return { account, publicClient, wallet };
}

export function sdkClient(): { client: Client; key: PrivateKey } {
  const raw = need('HEDERA_OPERATOR_KEY').replace(/^0x/, '');
  const key = raw.length > 64 ? PrivateKey.fromStringDer(raw) : PrivateKey.fromStringECDSA(raw);
  const client = Client.forTestnet().setOperator(AccountId.fromString(need('HEDERA_OPERATOR_ID')), key);
  return { client, key };
}

export function artifact(name: string): { abi: Abi; bytecode: Hex } {
  const p = join('artifacts', 'contracts', `${name}.sol`, `${name}.json`);
  if (!existsSync(p)) {
    console.error(`✗ ${p} not found. Run \`npx hardhat compile\` first.`);
    process.exit(1);
  }
  const j = JSON.parse(readFileSync(p, 'utf8'));
  return { abi: j.abi as Abi, bytecode: j.bytecode as Hex };
}

const DEPLOYMENTS = join('deployments', 'hedera-testnet.json');
export function readDeployments(): Record<string, string> {
  return existsSync(DEPLOYMENTS) ? JSON.parse(readFileSync(DEPLOYMENTS, 'utf8')) : {};
}
export function writeDeployments(d: Record<string, string>) {
  mkdirSync('deployments', { recursive: true });
  writeFileSync(DEPLOYMENTS, JSON.stringify({ ...readDeployments(), ...d }, null, 2) + '\n');
}

export const hashscan = (kind: 'contract' | 'transaction' | 'topic' | 'account', id: string) =>
  `https://hashscan.io/testnet/${kind}/${id}`;
