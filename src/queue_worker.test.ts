import { strict as assert } from "node:assert";
import { moderationBatch, playerAssetJob } from "./queue_worker.ts";

const jobs = [
  { player_id: "p-7", asset_id: "skin-1", event: "asset.created" as const },
  { player_id: "p-8", asset_id: "banner-2", event: "asset.updated" as const },
  { player_id: "p-9", asset_id: "emote-3", event: "asset.created" as const },
];

assert.equal(moderationBatch(jobs, 2).length, 2);
assert.equal(moderationBatch(jobs, 2)[1].asset_id, "banner-2");
assert.equal(playerAssetJob.safeParse(jobs[0]).success, true);
assert.equal(playerAssetJob.safeParse({ player_id: "p-7", asset_id: "skin-1", event: "chat" }).success, false);
console.log("worker decision test passed");
