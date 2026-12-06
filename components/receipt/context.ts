'use client';
import { createContext, useContext } from 'react';
import type { ReceiptData } from '@/lib/client/receipt';

export const ReceiptCtx = createContext<(d: ReceiptData) => void>(() => {});

export function useReceipt() {
  return useContext(ReceiptCtx);
}
