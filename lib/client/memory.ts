'use client';
import type { L10n } from '@/lib/types';

/**
 * Governed memory shared by the "What Mútiner Sceller knows about you" section and the assistant.
 * Lives only in this browser and never feeds the policy engine.
 */
export interface MemoryItem {
  id: string;
  text: L10n;
  state: 'fact' | 'hypothesis' | 'discarded';
  /** System facts (from configuration) cannot be revoked by the user. */
  locked?: boolean;
  /** The user's own wording after editing (shown in both languages). */
  custom?: string;
}

export const DEFAULT_MEMORY: MemoryItem[] = [
  { id: 'currency', text: { es: 'Operas en USD con un banco aliado en México.', en: 'You operate in USD with a partner bank in Mexico.' }, state: 'fact', locked: true },
  { id: 'approval', text: { es: 'Toda operación requiere tu aprobación.', en: 'Every operation requires your approval.' }, state: 'fact', locked: true },
  { id: 'short', text: { es: 'Priorizar instrumentos de corto plazo.', en: 'Prioritize short-term instruments.' }, state: 'hypothesis' },
  { id: 'liquidity', text: { es: 'Priorizar la liquidez de corto plazo para pagos operativos.', en: 'Prioritize short-term liquidity for operating payments.' }, state: 'hypothesis' },
  { id: 'visual', text: { es: 'Prefiere explicaciones visuales.', en: 'Prefers visual explanations.' }, state: 'hypothesis' },
];

const KEY = 'ms.memory.v3';
const EVENT = 'ms-memory-changed';

export function loadMemory(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as MemoryItem[];
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_MEMORY;
}

export function saveMemory(items: MemoryItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function setMemoryState(id: string, state: MemoryItem['state']) {
  saveMemory(loadMemory().map((i) => (i.id === id ? { ...i, state } : i)));
}

export function onMemoryChange(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function removeMemory(id: string) {
  saveMemory(loadMemory().filter((i) => i.id !== id));
}

export function editMemory(id: string, custom: string) {
  saveMemory(loadMemory().map((i) => (i.id === id ? { ...i, custom: custom.trim() || undefined } : i)));
}
