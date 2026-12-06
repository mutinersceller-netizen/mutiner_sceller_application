/**
 * Deploys MockUSDC → SecureVault → TKNUSD on Hedera testnet and links the vault to the token.
 * Usage: npm run deploy   (compiles first)
 */
import { parseAbi, type Address, type Hex } from 'viem';
import { artifact, hashscan, hedera, writeDeployments } from './_shared';

async function main() {
  const { account, publicClient, wallet } = hedera();
  console.log(`Operator / treasury EVM address: ${account.address}`);

  async function deploy(name: string, args: unknown[]): Promise<Address> {
    const { abi, bytecode } = artifact(name);
    const hash = await wallet.deployContract({ abi, bytecode, args });
    const r = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
    if (!r.contractAddress) throw new Error(`${name} deployment failed (${hash})`);
    console.log(`✓ ${name.padEnd(12)} ${r.contractAddress}  ${hashscan('contract', r.contractAddress)}`);
    return r.contractAddress;
  }

  const usdc = await deploy('MockUSDC', [account.address]);
  const vault = await deploy('SecureVault', [usdc, account.address]);
  const token = await deploy('TKNUSD', [vault, account.address]);

  const setToken: Hex = await wallet.writeContract({
    address: vault,
    abi: parseAbi(['function setToken(address token)']),
    functionName: 'setToken',
    args: [token],
  });
  await publicClient.waitForTransactionReceipt({ hash: setToken });
  console.log('✓ vault.setToken(token)');

  writeDeployments({ USDC_ADDRESS: usdc, VAULT_ADDRESS: vault, TOKEN_ADDRESS: token, treasury: account.address });
  console.log('\nAdd to .env.local and Vercel:\n');
  console.log(`USDC_ADDRESS=${usdc}\nVAULT_ADDRESS=${vault}\nTOKEN_ADDRESS=${token}\n`);
  console.log('Next: npm run seed');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
