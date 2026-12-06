import 'server-only';
import { getAddress, type Address, type Hex } from 'viem';

export class ConfigError extends Error {
  constructor(public variable: string) {
    super(`Missing environment variable ${variable}`);
  }
}

function req(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new ConfigError(name);
  return v;
}

/** Accepts raw hex (with or without 0x) or DER-encoded ECDSA hex; returns 0x + 32 bytes. */
export function normalizeEcdsaKey(raw: string): Hex {
  const k = raw.trim().replace(/^0x/, '');
  return `0x${k.length > 64 ? k.slice(-64) : k}` as Hex;
}

export const env = {
  get operatorId() {
    return req('HEDERA_OPERATOR_ID');
  },
  get operatorKeyRaw() {
    return req('HEDERA_OPERATOR_KEY');
  },
  get operatorKey(): Hex {
    return normalizeEcdsaKey(req('HEDERA_OPERATOR_KEY'));
  },
  get hederaRpc() {
    return process.env.HEDERA_RPC?.trim() || 'https://testnet.hashio.io/api';
  },
  get token(): Address {
    return getAddress(req('TOKEN_ADDRESS'));
  },
  get vault(): Address {
    return getAddress(req('VAULT_ADDRESS'));
  },
  get usdc(): Address {
    return getAddress(req('USDC_ADDRESS'));
  },
  get topicId() {
    return req('HCS_TOPIC_ID');
  },
  get sepoliaRpc() {
    return req('SEPOLIA_RPC_URL');
  },
  get ensParent() {
    return (process.env.ENS_PARENT?.trim() || 'mutiner.eth').toLowerCase();
  },
  get llmKey() {
    return process.env.LLM_API_KEY?.trim() || '';
  },
  get demoSupplierKeys(): Hex[] {
    return (process.env.DEMO_SUPPLIER_KEYS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(normalizeEcdsaKey);
  },
};
