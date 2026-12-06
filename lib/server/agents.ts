import 'server-only';
import { z } from 'zod';
import type { AgentOutput, L10n, PlanAction, RuleResult, TreasuryState } from '@/lib/types';
import { agentName } from './ens';
import { llmJson } from './llm';
import { POLICY } from './policy';
import { AGENT_PROMPTS } from './skills';

/** AXIOM Agent Skills package: SYSTEM.md + shared rules + assigned SKILL.md files, loaded per agent. */
const skills = (agent: 'treasury' | 'banking-risk') =>
  `\n\n# AXIOM agent instructions and skills (follow their procedure, rules and criteria)\n${AGENT_PROMPTS[agent]}\n\n# Output override\nIgnore the agent_response.json format mentioned above. This runtime only accepts the JSON schema given below; put your justification in reasoning.es and reasoning.en.`;


const usd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });

const Bilingual = z.object({ es: z.string().min(1).max(700), en: z.string().min(1).max(700) }).strict();

/** Closed action list. `.strict()` rejects any extra key, e.g. an address the model tries to add. */
export const ActionSchema = z
  .object({
    type: z.enum(POLICY.allowedActions),
    amount: z.number().positive().max(10_000_000).multipleOf(0.01),
  })
  .strict();

export const PlanSchema = z
  .object({
    actions: z.array(ActionSchema).max(3),
    verdict: z.enum(['OK', 'VETO']),
    reasoning: Bilingual,
  })
  .strict();

export const VerdictSchema = z.object({ verdict: z.enum(['OK', 'VETO']), reasoning: Bilingual }).strict();

const COMMON = `You are an agent inside Mútiner Sceller, a B2B treasury product.
Hard rules: you never sign, never move money, never output addresses, keys or URLs.
Reply with ONE JSON object only, no prose, no markdown.
Every human-readable text must be given in both Spanish (es, Mexico) and English (en), max 3 short sentences each, plain business language, no blockchain jargon.`;

/** Treasurer: proposes the placement plan. */
export async function treasurerAgent(s: TreasuryState, maxSafe: number, pendingInvoices: number) {
  const system = `${COMMON}
Role: Treasurer agent (${agentName('tesorero')}).${skills('treasury')}
Output schema: {"actions":[{"type":"vault.deposit","amount":<USD number>}],"verdict":"OK"|"VETO","reasoning":{"es":"…","en":"…"}}
Allowed action types: ${POLICY.allowedActions.join(', ')}. For this task only "vault.deposit" makes sense.
Policy you must respect: keep at least ${usd(POLICY.reserveMin)} liquid; never place more than 80% of idle cash.
If nothing should be placed, return "actions": [] and verdict "VETO".`;
  const user = JSON.stringify({
    idleCashUSD: s.liquid,
    alreadyInvestedUSD: s.principal,
    instrument: 'Money Market 5.2% APY (SecureVault)',
    upcomingInvoicesUSD: pendingInvoices,
    maxSafePlacementUSD: maxSafe,
  });
  try {
    const plan = await llmJson(PlanSchema, system, user);
    const out: AgentOutput = {
      role: 'tesorero',
      ens: agentName('tesorero'),
      verdict: plan.verdict,
      reasoning: plan.reasoning,
      source: 'llm',
    };
    return { output: out, actions: plan.actions as PlanAction[] };
  } catch (err) {
    console.warn('[agents] treasurer fell back to rules:', (err as Error).message);
    const actions: PlanAction[] = maxSafe > 0 ? [{ type: 'vault.deposit', amount: maxSafe }] : [];
    const out: AgentOutput = {
      role: 'tesorero',
      ens: agentName('tesorero'),
      verdict: maxSafe > 0 ? 'OK' : 'VETO',
      source: 'rules',
      reasoning:
        maxSafe > 0
          ? {
              es: `Plan determinista (LLM no disponible): colocar ${usd(maxSafe)} y conservar ${usd(s.liquid - maxSafe)} para operar y pagar ${usd(pendingInvoices)} en facturas.`,
              en: `Deterministic plan (LLM unavailable): place ${usd(maxSafe)} and keep ${usd(s.liquid - maxSafe)} to operate and pay ${usd(pendingInvoices)} in invoices.`,
            }
          : {
              es: 'Plan determinista (LLM no disponible): no hay capital ocioso por encima de la reserva.',
              en: 'Deterministic plan (LLM unavailable): there is no idle cash above the reserve.',
            },
    };
    return { output: out, actions };
  }
}

/** Risk: reviews the plan. A VETO blocks the proposal regardless of the policy engine. */
export async function riskAgent(context: Record<string, unknown>, rules: RuleResult[]): Promise<AgentOutput> {
  const system = `${COMMON}
Role: Risk agent (${agentName('riesgo')}). Review the proposed action against liquidity, concentration and counterparty risk.${skills('banking-risk')}
Output schema: {"verdict":"OK"|"VETO","reasoning":{"es":"…","en":"…"}}
Veto if any policy rule failed or if you see a concrete risk.`;
  const user = JSON.stringify({ ...context, policyResults: rules.map((r) => ({ id: r.id, ok: r.ok, rule: r.text.en })) });
  try {
    const v = await llmJson(VerdictSchema, system, user);
    return { role: 'riesgo', ens: agentName('riesgo'), verdict: v.verdict, reasoning: v.reasoning, source: 'llm' };
  } catch (err) {
    console.warn('[agents] risk fell back to rules:', (err as Error).message);
    const failed = rules.filter((r) => !r.ok).map((r) => r.id);
    return {
      role: 'riesgo',
      ens: agentName('riesgo'),
      verdict: failed.length ? 'VETO' : 'OK',
      source: 'rules',
      reasoning: failed.length
        ? { es: `Veto por reglas: ${failed.join(', ')} no se cumplen.`, en: `Veto by rules: ${failed.join(', ')} not met.` }
        : {
            es: 'Revisión determinista (LLM no disponible): todas las reglas se cumplen.',
            en: 'Deterministic review (LLM unavailable): all rules pass.',
          },
    };
  }
}

export function paymentsAgentForPlacement(liquidAfter: number, pendingTokenInvoices: number, pendingFiat: number): AgentOutput {
  const ok = liquidAfter >= pendingFiat;
  return {
    role: 'pagos',
    ens: agentName('pagos'),
    verdict: ok ? 'OK' : 'VETO',
    source: 'rules',
    reasoning: {
      es: `Facturas pendientes: ${usd(pendingFiat)} que el proveedor pide en fiat y ${usd(pendingTokenInvoices)} payables con TKN-USD (no consumen liquidez). Quedarían ${usd(liquidAfter)} líquidos.`,
      en: `Pending invoices: ${usd(pendingFiat)} the supplier wants in fiat and ${usd(pendingTokenInvoices)} payable with TKN-USD (no liquidity used). ${usd(liquidAfter)} would stay liquid.`,
    },
  };
}

export function orchestrator(agents: AgentOutput[], rules: RuleResult[], summary: L10n): AgentOutput {
  const vetoes = agents.filter((a) => a.verdict === 'VETO').map((a) => a.ens);
  const failed = rules.filter((r) => !r.ok).map((r) => r.id);
  const ok = vetoes.length === 0 && failed.length === 0;
  return {
    role: 'orchestrator',
    ens: agentName('orchestrator'),
    verdict: ok ? 'OK' : 'VETO',
    source: 'rules',
    reasoning: ok
      ? {
          es: `${summary.es} ${rules.length}/${rules.length} reglas cumplidas y sin vetos. Espera tu aprobación.`,
          en: `${summary.en} ${rules.length}/${rules.length} rules pass with no vetoes. Awaiting your approval.`,
        }
      : {
          es: `Bloqueada. ${failed.length ? `Reglas no cumplidas: ${failed.join(', ')}. ` : ''}${vetoes.length ? `Vetos: ${vetoes.join(', ')}.` : ''}`,
          en: `Blocked. ${failed.length ? `Rules not met: ${failed.join(', ')}. ` : ''}${vetoes.length ? `Vetoes: ${vetoes.join(', ')}.` : ''}`,
        },
  };
}
