'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { InvoiceView, L10n, SettlementRow, TreasuryState, TxRef } from '@/lib/types';
import type { NotifyLevel } from '@/lib/client/account';
import type { ReceiptData } from '@/lib/client/receipt';
import type { PetId } from './pets';

/** Decisions and detections the app reports to the assistant's history. */
export type AppEvent =
  | { type: 'opportunity'; key: string; deposit: number; keep: number }
  | { type: 'tokensReceived'; key: string; amount: number }
  | { type: 'placementExecuted'; key: string; deposit: number; keep: number; tx?: TxRef; receipt?: ReceiptData }
  | { type: 'placementRejected'; key: string }
  | { type: 'tokenPaid'; key: string; supplier: string; amount: number; invested: number; tx?: TxRef; receipt?: ReceiptData }
  | { type: 'fiatPaid'; key: string; supplier: string; amount: number; folio: string; tx?: TxRef }
  | { type: 'redeemed'; key: string; tokens: number; amount: number; folio: string; account: string; tx?: TxRef; receipt?: ReceiptData }
  | { type: 'blocked'; key: string; reason: L10n };

/** Live view of the app the assistant answers from (never used to move money). */
export interface Snapshot {
  role: 'treasury' | 'collect' | null;
  treasury?: TreasuryState;
  proposal?: { status: string; deposit: number; keep: number };
  invoices?: InvoiceView[];
  supplier?: { name: string; balance: number; history: SettlementRow[] };
}

export type Intent =
  | 'whyToken'
  | 'prioritizeLiquidity'
  | 'summary'
  | 'whenTransfer'
  | 'backing'
  | 'balance'
  | 'moveMoney'
  | 'greeting'
  | 'help';

export interface Reply {
  intent: Intent;
  /** Snapshot taken when the user asked, so the answer stays coherent after the app changes. */
  snap: Snapshot;
  events: AppEvent[];
}

export type Msg =
  | { id: number; at: number; from: 'ai'; kind: 'greeting' }
  | { id: number; at: number; from: 'ai'; kind: 'event'; event: AppEvent }
  | { id: number; at: number; from: 'ai'; kind: 'reply'; reply: Reply }
  | { id: number; at: number; from: 'ai'; kind: 'learning'; choice?: 'remembered' | 'today' }
  | { id: number; at: number; from: 'user'; kind: 'text'; text: string };

interface Ctx {
  messages: Msg[];
  open: boolean;
  setOpen: (v: boolean) => void;
  unread: number;
  typing: boolean;
  pet: PetId;
  setPet: (p: PetId) => void;
  pickerOpen: boolean;
  setPickerOpen: (v: boolean) => void;
  snapshot: Snapshot;
  sync: (s: Partial<Snapshot>) => void;
  record: (e: AppEvent) => void;
  send: (text: string) => void;
  chooseLearning: (id: number, choice: 'remembered' | 'today') => void;
}

const AssistantCtx = createContext<Ctx | null>(null);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Rule-based intent detection (ES/EN). The assistant explains and suggests; it never executes. */
export function detectIntent(text: string): Intent {
  const s = norm(text);
  if (/(por que|porque|why|benefit|ventaja|conviene).*token|token.*(conviene|why|benefit|ventaja)/.test(s)) return 'whyToken';
  if (/(cuando|when).*(llega|arrive|transfer|fiat|dinero|money)|\b(llega|arrive)\b/.test(s)) return 'whenTransfer';
  if (/(respaldo|backing|backed|1:1|garantia|collateral)/.test(s)) return 'backing';
  if (/(resum|summar|movimientos|actividad|activity|today|hoy|historial|history)/.test(s)) return 'summary';
  if (/(prioriza|priorizar|prioritize|prioridad|priority|liquidez|liquidity)/.test(s)) return 'prioritizeLiquidity';
  if (/\b(invierte|invertir|paga|pagar|transfiere|transferir|retira|retirar|mueve|mover|deposita|depositar|canjea|canjear|invest|pay|transfer|withdraw|move|send|deposit|redeem)\b/.test(s)) return 'moveMoney';
  if (/(saldo|balance|cuanto|how much|efectivo|cash|rendimiento|yield|invertido|invested)/.test(s)) return 'balance';
  if (/^(hola|hi|hello|hey|buen|buenas|que tal)/.test(s)) return 'greeting';
  return 'help';
}

/** Decisions and blocks always count as important; proactive tips and replies do not. */
const IMPORTANT = new Set<AppEvent['type']>(['placementExecuted', 'tokenPaid', 'fiatPaid', 'redeemed', 'blocked']);

export function AssistantProvider({ role, notify = 'all', children }: { role: Snapshot['role']; notify?: NotifyLevel; children: ReactNode }) {
  const idRef = useRef(1);
  const nextId = () => idRef.current++;
  const [messages, setMessages] = useState<Msg[]>(() => [{ id: 0, at: Date.now(), from: 'ai', kind: 'greeting' }]);
  const [open, setOpenState] = useState(false);
  const [unread, setUnread] = useState(notify === 'all' ? 1 : 0);
  const notifyRef = useRef(notify);
  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);
  const [typing, setTyping] = useState(false);
  const [pet, setPetState] = useState<PetId>('cat');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot>({ role });
  const seen = useRef(new Set<string>());
  const openRef = useRef(open);
  const snapRef = useRef(snapshot);
  const eventsRef = useRef<AppEvent[]>([]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    snapRef.current = snapshot;
  }, [snapshot]);
  useEffect(() => {
    setSnapshot((s) => ({ ...s, role }));
  }, [role]);
  useEffect(() => {
    try {
      const p = localStorage.getItem('ms.pet') as PetId | null;
      if (p) setPetState(p);
    } catch {
      /* ignore */
    }
  }, []);

  const pushAi = useCallback((m: Msg, important = false) => {
    setMessages((xs) => [...xs, m]);
    const level = notifyRef.current;
    if (!openRef.current && (level === 'all' || (level === 'important' && important))) setUnread((n) => n + 1);
  }, []);

  const setOpen = useCallback((v: boolean) => {
    setOpenState(v);
    if (v) setUnread(0);
    else setPickerOpen(false);
  }, []);

  const setPet = useCallback((p: PetId) => {
    setPetState(p);
    try {
      localStorage.setItem('ms.pet', p);
    } catch {
      /* ignore */
    }
  }, []);

  const sync = useCallback((s: Partial<Snapshot>) => setSnapshot((cur) => ({ ...cur, ...s })), []);

  const record = useCallback(
    (e: AppEvent) => {
      if (seen.current.has(e.key)) return;
      seen.current.add(e.key);
      eventsRef.current = [...eventsRef.current, e];
      pushAi({ id: nextId(), at: Date.now(), from: 'ai', kind: 'event', event: e }, IMPORTANT.has(e.type));
    },
    [pushAi],
  );

  const send = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setMessages((xs) => [...xs, { id: nextId(), at: Date.now(), from: 'user', kind: 'text', text: clean }]);
      const intent = detectIntent(clean);
      setTyping(true);
      setTimeout(() => {
        setTyping(false);
        pushAi({
          id: nextId(),
          at: Date.now(),
          from: 'ai',
          kind: 'reply',
          reply: { intent, snap: snapRef.current, events: eventsRef.current },
        });
        if (intent === 'prioritizeLiquidity') pushAi({ id: nextId(), at: Date.now(), from: 'ai', kind: 'learning' });
      }, 750);
    },
    [pushAi],
  );

  const chooseLearning = useCallback((id: number, choice: 'remembered' | 'today') => {
    setMessages((xs) => xs.map((m) => (m.id === id && m.kind === 'learning' ? { ...m, choice } : m)));
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      messages,
      open,
      setOpen,
      unread,
      typing,
      pet,
      setPet,
      pickerOpen,
      setPickerOpen,
      snapshot,
      sync,
      record,
      send,
      chooseLearning,
    }),
    [messages, open, setOpen, unread, typing, pet, setPet, pickerOpen, snapshot, sync, record, send, chooseLearning],
  );

  return <AssistantCtx.Provider value={value}>{children}</AssistantCtx.Provider>;
}

export function useAssistant(): Ctx {
  const v = useContext(AssistantCtx);
  if (!v) throw new Error('useAssistant outside provider');
  return v;
}
