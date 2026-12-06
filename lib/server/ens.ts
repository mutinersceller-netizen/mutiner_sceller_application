import 'server-only';
import { privateKeyToAccount } from 'viem/accounts';
import { createPublicClient, getAddress, http, isAddress, parseAbi, type Address, type PublicClient } from 'viem';
import { sepolia } from 'viem/chains';
import { namehash, normalize } from 'viem/ens';
import { HEDERA_COIN_TYPE } from '@/lib/chain';
import type { AgentRole, L10n } from '@/lib/types';
import { env } from './env';

const resolverAbi = parseAbi(['function addr(bytes32 node, uint256 coinType) view returns (bytes)']);
const ZERO = '0x0000000000000000000000000000000000000000';

let _client: PublicClient | undefined;
export function sepoliaClient(): PublicClient {
  return (_client ??= createPublicClient({
    chain: sepolia,
    transport: http(env.sepoliaRpc, { timeout: 15_000 }),
  }) as PublicClient);
}

export function suppliersParent(): string {
  return `proveedores.${env.ensParent}`;
}

export function agentName(role: AgentRole): string {
  return `${role}.${env.ensParent}`;
}

async function text(name: string, key: string): Promise<string | null> {
  try {
    return await sepoliaClient().getEnsText({ name, key });
  } catch {
    return null;
  }
}

/** Reads addr(node, 2147483944) — the Hedera (EVM chain 296) address, per ENSIP-11. */
async function hederaAddr(name: string): Promise<Address | null> {
  const client = sepoliaClient();
  const resolver = await client.getEnsResolver({ name }).catch(() => null);
  if (!resolver || resolver === ZERO) return null;
  const raw = await client
    .readContract({ address: resolver, abi: resolverAbi, functionName: 'addr', args: [namehash(name), HEDERA_COIN_TYPE] })
    .catch(() => '0x' as const);
  if (!raw || raw === '0x' || raw.length !== 42) return null;
  return isAddress(raw) ? getAddress(raw) : null;
}

export interface SupplierResolution {
  name: string;
  valid: boolean;
  underParent: boolean;
  address: Address | null;
  accepts: string | null;
  displayName: string | null;
  error?: L10n;
}

/** Live resolution of a supplier name. Nothing is cached and no address is hard-coded. */
export async function resolveSupplier(input: string): Promise<SupplierResolution> {
  let name: string;
  try {
    name = normalize(input.trim());
  } catch {
    return {
      name: input,
      valid: false,
      underParent: false,
      address: null,
      accepts: null,
      displayName: null,
      error: { es: 'El nombre ENS no es válido.', en: 'The ENS name is not valid.' },
    };
  }
  const parent = suppliersParent();
  const underParent = name.endsWith(`.${parent}`) && name.split('.').length === parent.split('.').length + 1;
  if (!underParent) {
    return {
      name,
      valid: false,
      underParent,
      address: null,
      accepts: null,
      displayName: null,
      error: {
        es: `El nombre debe colgar directamente de ${parent}.`,
        en: `The name must sit directly under ${parent}.`,
      },
    };
  }
  const [address, accepts, displayName] = await Promise.all([
    hederaAddr(name),
    text(name, 'mutiner.accepts'),
    text(name, 'name'),
  ]);
  if (!accepts && !address) {
    const fb = demoFallback(name);
    if (fb) return { name, valid: true, underParent, ...fb };
    return {
      name,
      valid: false,
      underParent,
      address: null,
      accepts: null,
      displayName: null,
      error: {
        es: 'Ese nombre no existe en ENS Sepolia o no tiene registros de Mútiner.',
        en: 'That name does not exist on ENS Sepolia or has no Mútiner records.',
      },
    };
  }
  return { name, valid: true, underParent, address, accepts, displayName };
}

export interface AgentResolution {
  role: AgentRole;
  name: string;
  resolved: boolean;
  description: string | null;
  url: string | null;
  ensRole: string | null;
  hcsTopic: string | null;
}

export async function resolveAgent(role: AgentRole): Promise<AgentResolution> {
  const name = agentName(role);
  const [description, url, ensRole, hcsTopic] = await Promise.all([
    text(name, 'description'),
    text(name, 'url'),
    text(name, 'mutiner.role'),
    text(name, 'mutiner.hcs-topic'),
  ]);
  return { role, name, resolved: Boolean(description || ensRole || url), description, url, ensRole, hcsTopic };
}

export async function ensHealthy(): Promise<boolean> {
  try {
    await sepoliaClient().getBlockNumber();
    return true;
  } catch {
    return false;
  }
}

/**
 * Demo fallback (ALLOW_ENS_FALLBACK=1): when a supplier name is not registered on ENS Sepolia yet,
 * use the demo supplier wallets from DEMO_SUPPLIER_KEYS (order: logistica, consultoria).
 * Turn it off (ALLOW_ENS_FALLBACK=0) once the ENS records exist.
 */
function demoFallback(name: string): { address: Address | null; accepts: string; displayName: string } | null {
  if (process.env.ALLOW_ENS_FALLBACK !== '1') return null;
  const label = name.split('.')[0];
  const keys = (process.env.DEMO_SUPPLIER_KEYS ?? '').split(',').map((k) => k.trim()).filter(Boolean);
  const idx: Record<string, number> = { logistica: 0, consultoria: 1 };
  const names: Record<string, string> = { logistica: 'Logística Express S.A.', consultoria: 'Consultoría Tech', suministros: 'Suministros Industriales' };
  if (label === 'suministros') return { address: null, accepts: 'FIAT', displayName: names.suministros };
  const k = keys[idx[label]];
  if (k === undefined) return null;
  const hex = ('0x' + k.replace(/^0x/, '').slice(-64)) as `0x${string}`;
  return { address: privateKeyToAccount(hex).address, accepts: 'TKN-USD@296', displayName: names[label] };
}
