import type { AgentRole } from '@/lib/types';
import { POLICY } from '@/lib/server/policy';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CARDS: Record<AgentRole, { purpose: string; inputs: string[]; outputs: string[]; llm: boolean }> = {
  orchestrator: {
    purpose: 'Combines agent verdicts and policy results; publishes proposal hashes to HCS.',
    inputs: ['agent verdicts', 'policy results'],
    outputs: ['proposal status', 'HCS audit message'],
    llm: false,
  },
  tesorero: {
    purpose: 'Proposes how much idle cash to place in SecureVault.',
    inputs: ['MockUSDC balance', 'vault principal', 'pending invoices', 'max safe placement'],
    outputs: ['typed plan: vault.deposit | vault.withdraw | token.mintFor (amount only, no addresses)'],
    llm: true,
  },
  riesgo: {
    purpose: 'Reviews a plan for liquidity, concentration and counterparty risk; can veto.',
    inputs: ['plan', 'policy results'],
    outputs: ['OK | VETO + reasoning'],
    llm: true,
  },
  pagos: {
    purpose: 'Resolves suppliers on ENS (addr coinType 2147483944, mutiner.accepts) and checks liquidity for payments.',
    inputs: ['supplier ENS name', 'invoice'],
    outputs: ['recipient address (from ENS)', 'payment rail suggestion'],
    llm: false,
  },
};

/** Target of each agent's ENS `url` text record. */
export async function GET(_req: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const card = CARDS[role as AgentRole];
  if (!card) return Response.json({ error: 'unknown agent' }, { status: 404 });
  return Response.json({
    role,
    ...card,
    policy: {
      R1: 'human signature required',
      R2: `minimum reserve ${POLICY.reserveMin} USD`,
      R3: 'placement <= 80% of idle cash',
      R4: `invoice <= ${POLICY.invoiceMax} USD`,
      R5: 'suppliers only under proveedores.<ENS_PARENT>',
      R6: 'TKN-USD supply <= vault backing',
      R7: 'revalidation at approval',
      R8: 'destinations fixed by configuration / ENS',
    },
    signs: false,
  });
}
