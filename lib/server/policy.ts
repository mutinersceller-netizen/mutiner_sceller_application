import 'server-only';
import type { PlanAction, RuleResult } from '@/lib/types';

/**
 * Deterministic policy engine. Runs before a proposal is shown AND again at approval time (R7).
 * The LLM never sees or changes these thresholds.
 */
export const POLICY = {
  reserveMin: 100_000, // R2
  maxPlacementRatio: 0.8, // R3
  invoiceMax: 50_000, // R4
  proposalTtlMs: 15 * 60 * 1000,
  allowedActions: ['vault.deposit', 'vault.withdraw', 'token.mintFor'] as const,
};

const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

type Phase = 'propose' | 'approve';

function r1(phase: Phase): RuleResult {
  return phase === 'propose'
    ? {
        id: 'R1',
        ok: true,
        text: {
          es: 'Firma humana obligatoria: nada se ejecuta sin tu aprobación.',
          en: 'Human signature required: nothing runs without your approval.',
        },
      }
    : { id: 'R1', ok: true, text: { es: 'Aprobación humana recibida.', en: 'Human approval received.' } };
}

function r7(phase: Phase, notExpired: boolean): RuleResult | null {
  if (phase !== 'approve') return null;
  return {
    id: 'R7',
    ok: notExpired,
    text: notExpired
      ? { es: 'Revalidado con saldos frescos al aprobar.', en: 'Revalidated with fresh balances at approval.' }
      : { es: 'La propuesta caducó (15 min). Genera una nueva.', en: 'The proposal expired (15 min). Generate a new one.' },
  };
}

export function evalPlacement(p: {
  idle: number;
  actions: PlanAction[];
  phase: Phase;
  notExpired?: boolean;
}): RuleResult[] {
  const deposit = p.actions.filter((a) => a.type === 'vault.deposit').reduce((s, a) => s + a.amount, 0);
  const onlyAllowed = p.actions.every((a) => a.type === 'vault.deposit');
  const remaining = p.idle - deposit;
  const cap = p.idle * POLICY.maxPlacementRatio;
  const rules: (RuleResult | null)[] = [
    r1(p.phase),
    {
      id: 'R2',
      ok: remaining >= POLICY.reserveMin,
      text: {
        es: `Reserva mínima de ${usd(POLICY.reserveMin)}: quedarían ${usd(remaining)} líquidos.`,
        en: `Minimum reserve of ${usd(POLICY.reserveMin)}: ${usd(remaining)} would stay liquid.`,
      },
    },
    {
      id: 'R3',
      ok: deposit > 0 && deposit <= cap,
      text: {
        es: `Colocación ≤ 80% del saldo ocioso: ${usd(deposit)} de un tope de ${usd(cap)}.`,
        en: `Placement ≤ 80% of idle cash: ${usd(deposit)} of a ${usd(cap)} cap.`,
      },
    },
    r7(p.phase, p.notExpired ?? true),
    {
      id: 'R8',
      ok: onlyAllowed,
      text: onlyAllowed
        ? {
            es: 'Destino fijo desde la configuración (SecureVault). El plan no contiene direcciones.',
            en: 'Fixed destination from configuration (SecureVault). The plan contains no addresses.',
          }
        : {
            es: 'El plan contiene acciones fuera de la lista permitida para esta propuesta.',
            en: 'The plan contains actions outside the allowed list for this proposal.',
          },
    },
  ];
  return rules.filter((r): r is RuleResult => r !== null);
}

export function evalInvoice(p: {
  amount: number;
  ens: string;
  underParent: boolean;
  parent: string;
  address: string | null;
  expectedAddress?: string;
  backing: number;
  supply: number;
  phase: Phase;
  notExpired?: boolean;
}): RuleResult[] {
  const addrOk =
    Boolean(p.address) && (!p.expectedAddress || p.expectedAddress.toLowerCase() === p.address!.toLowerCase());
  const rules: (RuleResult | null)[] = [
    r1(p.phase),
    {
      id: 'R4',
      ok: p.amount > 0 && p.amount <= POLICY.invoiceMax,
      text: {
        es: `Factura ≤ ${usd(POLICY.invoiceMax)}: ${usd(p.amount)}.`,
        en: `Invoice ≤ ${usd(POLICY.invoiceMax)}: ${usd(p.amount)}.`,
      },
    },
    {
      id: 'R5',
      ok: p.underParent,
      text: {
        es: `Proveedor bajo ${p.parent}: ${p.ens}.`,
        en: `Supplier under ${p.parent}: ${p.ens}.`,
      },
    },
    {
      id: 'R6',
      ok: p.supply + p.amount <= p.backing,
      text: {
        es: `Respaldo on-chain: ${usd(p.supply + p.amount)} TKN-USD en circulación vs ${usd(p.backing)} invertidos.`,
        en: `On-chain backing: ${usd(p.supply + p.amount)} TKN-USD outstanding vs ${usd(p.backing)} invested.`,
      },
    },
    r7(p.phase, p.notExpired ?? true),
    {
      id: 'R8',
      ok: addrOk,
      text: addrOk
        ? {
            es: 'Destino tomado del registro ENS del proveedor (Hedera, coinType 2147483944).',
            en: "Destination taken from the supplier's ENS record (Hedera, coinType 2147483944).",
          }
        : p.address
          ? {
              es: 'La dirección ENS del proveedor cambió desde que se creó la propuesta.',
              en: "The supplier's ENS address changed since the proposal was created.",
            }
          : {
              es: 'El proveedor no publica una dirección Hedera en ENS.',
              en: 'The supplier does not publish a Hedera address in ENS.',
            },
    },
  ];
  return rules.filter((r): r is RuleResult => r !== null);
}

export const allPass = (rules: RuleResult[]) => rules.every((r) => r.ok);

/** Deterministic upper bound the Treasurer agent is told about (it may propose less). */
export function maxSafePlacement(idle: number): number {
  const raw = Math.min(idle - POLICY.reserveMin, idle * POLICY.maxPlacementRatio);
  return raw > 0 ? Math.floor(raw / 1000) * 1000 : 0;
}
