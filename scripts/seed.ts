/**
 * Seeds the demo:
 *  - grants TREASURY on SecureVault and TKNUSD to the operator account
 *  - mints 500,000 MockUSDC to the treasury (operator)
 *  - funds the demo supplier accounts (DEMO_SUPPLIER_KEYS) with a little HBAR for gas
 * Usage: npm run seed
 */
import { getAddress, keccak256, parseAbi, toBytes } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { AccountId, Hbar, TransferTransaction } from '@hashgraph/sdk';
import { ecdsa, hedera, need, sdkClient } from './_shared';

const roleAbi = parseAbi([
  'function grantRole(bytes32 role, address account)',
  'function hasRole(bytes32 role, address account) view returns (bool)',
]);
const usdcAbi = parseAbi([
  'function mint(address to, uint256 amount)',
  'function balanceOf(address) view returns (uint256)',
]);
const TREASURY = keccak256(toBytes('TREASURY'));

async function main() {
  const { account, publicClient, wallet } = hedera();
  const usdc = getAddress(need('USDC_ADDRESS'));
  const vault = getAddress(need('VAULT_ADDRESS'));
  const token = getAddress(need('TOKEN_ADDRESS'));

  for (const [name, addr] of [
    ['SecureVault', vault],
    ['TKNUSD', token],
  ] as const) {
    const has = await publicClient.readContract({ address: addr, abi: roleAbi, functionName: 'hasRole', args: [TREASURY, account.address] });
    if (has) {
      console.log(`• ${name}: TREASURY already granted`);
      continue;
    }
    const h = await wallet.writeContract({ address: addr, abi: roleAbi, functionName: 'grantRole', args: [TREASURY, account.address] });
    await publicClient.waitForTransactionReceipt({ hash: h });
    console.log(`✓ ${name}: TREASURY → ${account.address}`);
  }

  const bal = await publicClient.readContract({ address: usdc, abi: usdcAbi, functionName: 'balanceOf', args: [account.address] });
  const target = 500_000n * 1_000_000n;
  if (bal >= target) {
    console.log(`• Treasury already holds ${Number(bal) / 1e6} MockUSDC`);
  } else {
    const h = await wallet.writeContract({ address: usdc, abi: usdcAbi, functionName: 'mint', args: [account.address, target - bal] });
    await publicClient.waitForTransactionReceipt({ hash: h });
    console.log(`✓ Minted ${Number(target - bal) / 1e6} MockUSDC to treasury`);
  }

  const keys = (process.env.DEMO_SUPPLIER_KEYS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (keys.length) {
    const { client } = sdkClient();
    for (const k of keys) {
      const addr = privateKeyToAccount(ecdsa(k)).address;
      const tx = await new TransferTransaction()
        .addHbarTransfer(AccountId.fromString(need('HEDERA_OPERATOR_ID')), new Hbar(-10))
        .addHbarTransfer(AccountId.fromEvmAddress(0, 0, addr), new Hbar(10))
        .execute(client);
      await tx.getReceipt(client);
      console.log(`✓ Funded demo supplier ${addr} with 10 HBAR (account auto-created if new)`);
    }
    client.close();
  } else {
    console.log('• DEMO_SUPPLIER_KEYS empty: skipping supplier funding');
  }
  console.log('\nNext: npm run create-topic');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
