/**
 * Creates the HCS audit topic. Only the operator key can submit (submitKey), anyone can read.
 * Usage: npm run create-topic
 */
import { TopicCreateTransaction } from '@hashgraph/sdk';
import { hashscan, sdkClient, writeDeployments } from './_shared';

async function main() {
  const { client, key } = sdkClient();
  const tx = await new TopicCreateTransaction()
    .setTopicMemo('Mutiner Sceller audit log (proposal hashes, approvals, executions)')
    .setSubmitKey(key.publicKey)
    .setAdminKey(key.publicKey)
    .execute(client);
  const receipt = await tx.getReceipt(client);
  const topicId = receipt.topicId?.toString();
  if (!topicId) throw new Error('No topic id in receipt');
  writeDeployments({ HCS_TOPIC_ID: topicId });
  console.log(`✓ HCS topic ${topicId}  ${hashscan('topic', topicId)}`);
  console.log(`\nAdd to .env.local and Vercel:\nHCS_TOPIC_ID=${topicId}\n\nNext: npm run ens-setup`);
  client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
