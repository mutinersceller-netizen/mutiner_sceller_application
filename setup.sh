#!/bin/bash
# Mútiner Sceller (frontend + backend): toma tus llaves del .env.local de la carpeta de arriba,
# despliega los contratos en Hedera testnet, crea el topic HCS y arranca la app.
set -e
cd "$(dirname "$0")"
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm use 22 >/dev/null 2>&1 || true

if [ ! -f .env.local ]; then
  node -e '
    const fs=require("fs");const src=fs.readFileSync("../.env.local","utf8");const e={};
    for (const l of src.split("\n")) { const i=l.indexOf("="); if(i>0 && !l.trim().startsWith("#")) e[l.slice(0,i).trim()]=l.slice(i+1).trim(); }
    const out=[
      "HEDERA_OPERATOR_ID="+(e.HEDERA_OPERATOR_ID||""),
      "HEDERA_OPERATOR_KEY="+(e.HEDERA_OPERATOR_KEY||""),
      "HEDERA_RPC="+(e.HEDERA_RPC||"https://testnet.hashio.io/api"),
      "SEPOLIA_RPC_URL="+(e.SEPOLIA_RPC_URL||"https://ethereum-sepolia-rpc.publicnode.com"),
      "ENS_PARENT="+(e.ENS_PARENT||"mutiner.eth"),
      "LLM_API_KEY="+(e.ANTHROPIC_API_KEY||e.LLM_API_KEY||""),
      "LLM_MODEL="+(e.LLM_MODEL||"claude-sonnet-5-5"),
      "DEMO_SUPPLIER_KEYS="+[e.SUPPLIER_LOGISTICA_KEY,e.SUPPLIER_CONSULTORIA_KEY].filter(Boolean).join(","),
      "ALLOW_ENS_FALLBACK=1",
      "UPSTASH_REDIS_REST_URL=","UPSTASH_REDIS_REST_TOKEN=",
    ];
    fs.writeFileSync(".env.local", out.join("\n")+"\n"); console.log("✓ .env.local creado desde ../.env.local");'
fi

npm install --no-audit --no-fund

sync_env() {
node -e '
  const fs=require("fs");const d=JSON.parse(fs.readFileSync("deployments/hedera-testnet.json","utf8"));
  let env=fs.readFileSync(".env.local","utf8");
  for (const k of ["TOKEN_ADDRESS","VAULT_ADDRESS","USDC_ADDRESS","HCS_TOPIC_ID"]) {
    if (!d[k]) continue; const re=new RegExp("^"+k+"=.*$","m");
    env = re.test(env) ? env.replace(re,k+"="+d[k]) : env+k+"="+d[k]+"\n";
  }
  fs.writeFileSync(".env.local",env); console.log("✓ .env.local actualizado con direcciones y topic");'
}
if ! grep -q TOKEN_ADDRESS deployments/hedera-testnet.json 2>/dev/null; then
  npx hardhat compile --config hardhat.config.cjs
  npx tsx scripts/deploy.ts
fi
sync_env
DEMO_SUPPLIER_KEYS= npx tsx scripts/seed.ts        # idempotente; no vuelve a fondear proveedores
if ! grep -q HCS_TOPIC_ID deployments/hedera-testnet.json; then
  npx tsx scripts/create-topic.ts
fi
sync_env

(sleep 8 && open http://localhost:3000) &
npm run dev
