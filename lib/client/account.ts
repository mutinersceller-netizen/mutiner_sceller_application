'use client';

/**
 * Hybrid account kept in this browser (demo). One account can run the treasury AND
 * receive/redeem collections. Sign-in and wallet creation are simulated in this build:
 * nothing here signs transactions or holds private keys.
 */
export interface Wallet {
  id: string;
  alias: string;
  address: string;
  primary: boolean;
  /** metamask = connected through window.ethereum; created/demo = simulated address (no key). */
  origin: 'metamask' | 'created' | 'demo';
}

export type NotifyLevel = 'all' | 'important' | 'off';

export type BankId = 'BBVA' | 'Santander' | 'Banorte' | 'Citibanamex' | 'BofA';

/** Traditional bank account used for fiat redemptions (SPEI in Mexico, ACH in the US). */
export interface BankAccount {
  id: string;
  bank: BankId;
  holder: string;
  alias: string;
  /** 18-digit CLABE (Mexico) or "routing:account" (ACH). */
  number: string;
  currency: 'MXN' | 'USD';
  primary: boolean;
}

export const BANKS: { id: BankId; name: string; rail: 'SPEI' | 'ACH'; clabeCode?: string }[] = [
  { id: 'BBVA', name: 'BBVA México', rail: 'SPEI', clabeCode: '012' },
  { id: 'Santander', name: 'Santander México', rail: 'SPEI', clabeCode: '014' },
  { id: 'Banorte', name: 'Banorte', rail: 'SPEI', clabeCode: '072' },
  { id: 'Citibanamex', name: 'Citibanamex', rail: 'SPEI', clabeCode: '002' },
  { id: 'BofA', name: 'Bank of America', rail: 'ACH' },
];

export const bankInfo = (id: BankId) => BANKS.find((b) => b.id === id)!;

/** CLABE: 18 digits; the last one is a weighted (3,7,1) mod-10 check digit. */
export function clabeCheck(clabe: string): 'ok' | 'length' | 'digits' | 'checksum' {
  if (!/^\d+$/.test(clabe)) return 'digits';
  if (clabe.length !== 18) return 'length';
  const w = [3, 7, 1];
  const sum = clabe
    .slice(0, 17)
    .split('')
    .reduce((s, d, i) => s + ((Number(d) * w[i % 3]!) % 10), 0);
  return (10 - (sum % 10)) % 10 === Number(clabe[17]) ? 'ok' : 'checksum';
}

/** ABA routing number: 9 digits, 3-7-1 weighted checksum. */
export function abaCheck(r: string): boolean {
  if (!/^\d{9}$/.test(r)) return false;
  const d = r.split('').map(Number);
  return (3 * (d[0]! + d[3]! + d[6]!) + 7 * (d[1]! + d[4]! + d[7]!) + (d[2]! + d[5]! + d[8]!)) % 10 === 0;
}

/** "CLABE ****4821" or "ACH ****6789". */
export function maskBank(b: BankAccount): string {
  const acct = b.number.includes(':') ? b.number.split(':')[1]! : b.number;
  return `${bankInfo(b.bank).rail === 'ACH' ? 'ACH' : 'CLABE'} ****${acct.slice(-4)}`;
}

export function newBankId() {
  return `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Demo default: BBVA México, valid CLABE ending in 4821 (matches the bank leg shown in redemptions). */
export function defaultBank(holder: string): BankAccount {
  return {
    id: newBankId(),
    bank: 'BBVA',
    holder,
    alias: 'Cuenta Operativa',
    number: '012180000701234821',
    currency: 'MXN',
    primary: true,
  };
}

export interface Account {
  name: string;
  email: string;
  company?: string;
  rfc?: string;
  access: 'passkey' | 'manual';
  wallets: Wallet[];
  /** Traditional bank accounts (fiat). Older saved accounts may not have this field. */
  banks?: BankAccount[];
  /** ENS name used for the Collections context, resolved live. */
  ensName: string;
  settings: { notify: NotifyLevel };
  createdAt: number;
}

const KEY = 'ms.account.v1';
const SESSION = 'ms.session.v1';

/** Signing out keeps the account and settings; it only ends the session in this browser. */
export function loadSession(): boolean {
  try {
    return localStorage.getItem(SESSION) === '1';
  } catch {
    return false;
  }
}
export function saveSession(on: boolean) {
  try {
    if (on) localStorage.setItem(SESSION, '1');
    else localStorage.removeItem(SESSION);
  } catch {
    /* ignore */
  }
}
const EVENT = 'ms-account-changed';

export const PASSKEY_PREFILL = {
  name: 'Mariana López Arteaga',
  email: 'mariana.lopez@miempresademo.mx',
  company: 'Mi Empresa Demo S.A. de C.V.',
};

export function loadAccount(): Account | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Account) : null;
  } catch {
    return null;
  }
}

export function saveAccount(a: Account) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function onAccountChange(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/** Removes every key this app keeps in the browser. */
export function wipeLocalData() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('ms.')) localStorage.removeItem(k);
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('ms.')) sessionStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

/** Random, well-formed EVM address for simulated wallets. Not backed by any key. */
export function simulatedAddress(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function newWalletId() {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Real MetaMask connection when the extension exists; otherwise null (caller may simulate). */
export async function connectMetaMask(): Promise<string | null> {
  const eth = (window as unknown as { ethereum?: { request: (a: { method: string }) => Promise<unknown> } }).ethereum;
  if (!eth) return null;
  const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
  return accounts?.[0] ?? null;
}

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || 'MS'
  );
}
