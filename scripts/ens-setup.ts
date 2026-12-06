/**
 * Creates the ENS tree on Sepolia and writes all records the app reads live:
 *
 *   <ENS_PARENT>                         (you must own it on Sepolia, wrapped or unwrapped)
 *   ├─ orchestrator / tesorero / riesgo / pagos
 *   │    text: description, url, mutiner.role, mutiner.hcs-topic ; addr(2147483944)=treasury
 *   └─ proveedores
 *      ├─ logistica   addr(2147483944)=<DEMO_SUPPLIER_KEYS[0]>  mutiner.accepts=TKN-USD@296
 *      ├─ consultoria addr(2147483944)=<DEMO_SUPPLIER_KEYS[1]>  mutiner.accepts=TKN-USD@296
 *      └─ suministros                                           mutiner.accepts=FIAT
 *
 * Optional overrides: SUPPLIER_LOGISTICA_ADDRESS, SUPPLIER_CONSULTORIA_ADDRESS (instead of keys).
 * Usage: npm run ens-setup   (needs ENS_OWNER_KEY with Sepolia ETH, SEPOLIA_RPC_URL, APP_URL)
 */
import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  getAddress,
  http,
  labelhash,
  namehash,
  parseAbi,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';
import { ecdsa, need } from './_shared';

const REGISTRY: Address = '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e';
const NAME_WRAPPER: Address = '0x0635513f179D50A207757E05759CbD106d7dFcE8'; // Sepolia
const PUBLIC_RESOLVER: Address = '0x8FADE66B79cC9f707aB26799354482EB93a5B7dD'; // Sepolia
const HEDERA_COIN_TYPE = 2147483944n;
const MAX_EXPIRY = 2n ** 64n - 1n;

const registryAbi = parseAbi([
  'function owner(bytes32 node) view returns (address)',
  'function resolver(bytes32 node) view returns (address)',
  'function setSubnodeRecord(bytes32 node, bytes32 label, address owner, address resolver, uint64 ttl)',
]);
const wrapperAbi = parseAbi([
  'function ownerOf(uint256 id) view returns (address)',
  'function setSubnodeRecord(bytes32 parentNode, string label, address owner, address resolver, uint64 ttl, uint32 fuses, uint64 expiry) returns (bytes32)',
]);
const resolverAbi = parseAbi([
  'function setText(bytes32 node, string key, string value)',
  'function setAddr(bytes32 node, uint256 coinType, bytes a)',
  'function text(bytes32 node, string key) view returns (string)',
  'function multicall(bytes[] data) returns (bytes[])',
]);

async function main() {
  const parent = (process.env.ENS_PARENT?.trim() || 'mutiner.eth').toLowerCase();
  const owner = privateKeyToAccount(ecdsa(need('ENS_OWNER_KEY')));
  const transport = http(need('SEPOLIA_RPC_URL'));
  const pub = createPublicClient({ chain: sepolia, transport });
  const wallet = createWalletClient({ account: owner, chain: sepolia, transport });
  const resolver = getAddress(process.env.ENS_RESOLVER?.trim() || PUBLIC_RESOLVER);
  const appUrl = need('APP_URL').replace(/\/$/, '');
  const topic = need('HCS_TOPIC_ID');
  const treasury = privateKeyToAccount(ecdsa(need('HEDERA_OPERATOR_KEY'))).address;

  const parentNode = namehash(parent);
  const registryOwner = await pub.readContract({ address: REGISTRY, abi: registryAbi, functionName: 'owner', args: [parentNode] });
  const wrapped = getAddress(registryOwner) === getAddress(NAME_WRAPPER);
  const effectiveOwner = wrapped
    ? await pub.readContract({ address: NAME_WRAPPER, abi: wrapperAbi, functionName: 'ownerOf', args: [BigInt(parentNode)] })
    : registryOwner;
  if (getAddress(effectiveOwner) !== owner.address) {
    console.error(`✗ ${parent} is owned by ${effectiveOwner}, not ${owner.address}. Use a name you own and set ENS_PARENT.`);
    process.exit(1);
  }
  console.log(`${parent}: owned by ${owner.address} (${wrapped ? 'wrapped' : 'unwrapped'})`);

  async function ensureSubname(parentName: string, label: string): Promise<Hex> {
    const name = `${label}.${parentName}`;
    const node = namehash(name);
    const [o, r] = await Promise.all([
      pub.readContract({ address: REGISTRY, abi: registryAbi, functionName: 'owner', args: [node] }),
      pub.readContract({ address: REGISTRY, abi: registryAbi, functionName: 'resolver', args: [node] }),
    ]);
    const already =
      getAddress(r) === resolver &&
      (getAddress(o) === owner.address || (wrapped && getAddress(o) === getAddress(NAME_WRAPPER)));
    if (already) {
      console.log(`• ${name} exists`);
      return node;
    }
    const hash = wrapped
      ? await wallet.writeContract({
          address: NAME_WRAPPER,
          abi: wrapperAbi,
          functionName: 'setSubnodeRecord',
          args: [namehash(parentName), label, owner.address, resolver, 0n, 0, MAX_EXPIRY],
        })
      : await wallet.writeContract({
          address: REGISTRY,
          abi: registryAbi,
          functionName: 'setSubnodeRecord',
          args: [namehash(parentName), labelhash(label), owner.address, resolver, 0n],
        });
    await pub.waitForTransactionReceipt({ hash });
    console.log(`✓ created ${name}`);
    return node;
  }

  async function setRecords(name: string, node: Hex, texts: Record<string, string>, hederaAddr?: Address) {
    const calls: Hex[] = Object.entries(texts).map(([k, v]) =>
      encodeFunctionData({ abi: resolverAbi, functionName: 'setText', args: [node, k, v] }),
    );
    if (hederaAddr) {
      calls.push(
        encodeFunctionData({ abi: resolverAbi, functionName: 'setAddr', args: [node, HEDERA_COIN_TYPE, hederaAddr] }),
      );
    }
    const hash = await wallet.writeContract({ address: resolver, abi: resolverAbi, functionName: 'multicall', args: [calls] });
    await pub.waitForTransactionReceipt({ hash });
    console.log(`✓ records ${name}: ${Object.keys(texts).join(', ')}${hederaAddr ? `, addr(2147483944)=${hederaAddr}` : ''}`);
  }

  const agents: Record<string, string> = {
    orchestrator: 'Coordinates agents and policy; publishes proposal hashes to HCS.',
    tesorero: 'Treasurer: proposes idle-cash placement in SecureVault (typed plan, no addresses).',
    riesgo: 'Risk: reviews plans and can veto.',
    pagos: 'Payments: resolves suppliers on ENS and suggests the payment rail.',
  };
  for (const [role, description] of Object.entries(agents)) {
    const node = await ensureSubname(parent, role);
    await setRecords(
      `${role}.${parent}`,
      node,
      { description, url: `${appUrl}/api/agents/${role}`, 'mutiner.role': role, 'mutiner.hcs-topic': topic },
      treasury,
    );
  }

  const prov = `proveedores.${parent}`;
  const provNode = await ensureSubname(parent, 'proveedores');
  await setRecords(prov, provNode, { description: 'Mutiner Sceller supplier registry' });

  const keys = (process.env.DEMO_SUPPLIER_KEYS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const addrFor = (i: number, override?: string): Address | undefined => {
    if (override?.trim()) return getAddress(override.trim());
    return keys[i] ? privateKeyToAccount(ecdsa(keys[i]!)).address : undefined;
  };
  const suppliers = [
    { label: 'logistica', name: 'Logística Express S.A.', accepts: 'TKN-USD@296', addr: addrFor(0, process.env.SUPPLIER_LOGISTICA_ADDRESS) },
    { label: 'consultoria', name: 'Consultoría Tech', accepts: 'TKN-USD@296', addr: addrFor(1, process.env.SUPPLIER_CONSULTORIA_ADDRESS) },
    { label: 'suministros', name: 'Suministros Industriales', accepts: 'FIAT', addr: undefined },
  ];
  for (const s of suppliers) {
    if (s.accepts !== 'FIAT' && !s.addr) {
      console.error(`✗ No address for ${s.label}: set DEMO_SUPPLIER_KEYS or SUPPLIER_${s.label.toUpperCase()}_ADDRESS`);
      process.exit(1);
    }
    const node = await ensureSubname(prov, s.label);
    await setRecords(`${s.label}.${prov}`, node, { name: s.name, 'mutiner.accepts': s.accepts }, s.addr);
  }
  console.log('\n✓ ENS ready. Names resolve live from the app.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
