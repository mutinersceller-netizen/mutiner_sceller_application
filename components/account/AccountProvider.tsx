'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadAccount, loadSession, onAccountChange, saveAccount, saveSession, wipeLocalData, type Account } from '@/lib/client/account';

interface Ctx {
  account: Account | null;
  ready: boolean;
  signedIn: boolean;
  signIn: () => void;
  signOut: () => void;
  update: (fn: (a: Account) => Account) => void;
  create: (a: Account) => void;
  /** Deletes the account and every local preference (memory, pet, language). */
  destroy: () => void;
}

const AccountCtx = createContext<Ctx | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setAccount(loadAccount());
    setSignedIn(loadSession());
    setReady(true);
    return onAccountChange(() => setAccount(loadAccount()));
  }, []);

  const update = useCallback((fn: (a: Account) => Account) => {
    const cur = loadAccount();
    if (!cur) return;
    const next = fn(cur);
    saveAccount(next);
    setAccount(next);
  }, []);

  const create = useCallback((a: Account) => {
    saveAccount(a);
    setAccount(a);
    saveSession(true);
    setSignedIn(true);
  }, []);

  const signIn = useCallback(() => {
    saveSession(true);
    setSignedIn(true);
  }, []);

  const signOut = useCallback(() => {
    saveSession(false);
    setSignedIn(false);
  }, []);

  const destroy = useCallback(() => {
    wipeLocalData();
    setAccount(null);
    setSignedIn(false);
  }, []);

  return <AccountCtx.Provider value={{ account, ready, signedIn, signIn, signOut, update, create, destroy }}>{children}</AccountCtx.Provider>;
}

export function useAccount(): Ctx {
  const v = useContext(AccountCtx);
  if (!v) throw new Error('useAccount outside provider');
  return v;
}
