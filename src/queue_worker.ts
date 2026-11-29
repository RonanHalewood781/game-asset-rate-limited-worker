import { z } from "zod";
import { InfraiQueue } from "./infrai_queue.ts";

export const playerAssetJob = z.object({
  player_id: z.string().min(1),
  asset_id: z.string().min(1),
  event: z.enum(["asset.created", "asset.updated"]),
});
export type PlayerAssetJob = z.infer<typeof playerAssetJob>;

export function moderationBatch(jobs: PlayerAssetJob[], concurrency: number): PlayerAssetJob[] {
  return jobs.slice(0, Math.max(0, concurrency));
}

export async function consumeModerationBatch(client: InfraiQueue, concurrency: number) {
  const result = await client.consume("game-assets", concurrency, 60);
  const messages = Array.isArray(result.messages) ? result.messages : [];
  return messages.flatMap((message) => {
    if (typeof message !== "object" || message === null) return [];
    const item = message as Record<string, unknown>;
    const parsed = playerAssetJob.safeParse(item.payload);
    return parsed.success ? [{ messageId: String(item.message_id), job: parsed.data }] : [];
  });
}

async function main(): Promise<void> {
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("Set INFRAI_API_KEY before starting the worker");
  const client = new InfraiQueue(key);
  const batch = await consumeModerationBatch(client, 4);
  for (const item of batch) {
    console.log(`moderating ${item.job.asset_id} for ${item.job.player_id}`);
    await client.ack("game-assets", item.messageId);
  }
  console.log(`processed ${batch.length} game asset job(s)`);
}

if (import.meta.main) await main();
