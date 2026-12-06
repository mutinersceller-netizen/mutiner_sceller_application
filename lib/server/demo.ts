import 'server-only';
import { tokenAbi, vaultAbi, fromUnits } from '@/lib/chain';
import type { TxRef } from '@/lib/types';
import { env } from './env';
import { UserError } from './errors';
import { confirmEvmTx, hederaPublic, hederaWallet, invalidateTreasuryCache } from './hedera';
import { SAMPLE_INVOICES } from './invoices';
import { store } from './store';

const COOLDOWN_S = 60;

export interface DemoResetResult {
  withdrawn: number;
  tx?: TxRef;
}

/**
 * Demo only: puts the shared treasury back to its starting point so the next visitor
 * sees the full flow again. Withdraws the vault principal (minus whatever still backs
 * outstanding TKN-USD) back to the treasury and clears proposals, invoice states and
 * the simulated fiat total. Limited to once per minute.
 */
export async function resetDemo(): Promise<DemoResetResult> {
  if (!(await store.setNx('demo:reset:cooldown', 1, COOLDOWN_S))) {
    throw new UserError(
      {
        es: 'La demo se reinició hace menos de un minuto. Espera un momento y vuelve a intentar.',
        en: 'The demo was reset less than a minute ago. Wait a moment and try again.',
      },
      undefined,
      429,
    );
  }

  const client = hederaPublic();
  const [principal, supply] = await Promise.all([
    client.readContract({ address: env.vault, abi: vaultAbi, functionName: 'principal' }),
    client.readContract({ address: env.token, abi: tokenAbi, functionName: 'totalSupply' }),
  ]);
  // The vault refuses to leave outstanding TKN-USD unbacked.
  const amount = principal > supply ? principal - supply : 0n;

  let tx: TxRef | undefined;
  if (amount > 0n) {
    const hash = await hederaWallet().writeContract({
      address: env.vault,
      abi: vaultAbi,
      functionName: 'withdraw',
      args: [amount],
    });
    tx = await confirmEvmTx(hash);
  }

  const current = await store.get<string>('placement:current');
  await Promise.all([
    current ? store.del(`proposal:${current}`) : Promise.resolve(),
    store.del('placement:current'),
    store.del('placement:last'),
    store.del('placement:creating'),
    store.del('fiat:total'),
    store.del('invoices:anchor'),
    ...SAMPLE_INVOICES.map((i) => store.del(`invoice:${i.id}`)),
  ]);
  invalidateTreasuryCache();
  return { withdrawn: fromUnits(amount), tx };
}
