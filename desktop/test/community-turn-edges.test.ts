import { afterEach, expect, it } from "vitest";
import { makeHarness, seedAccounts, type Harness } from "./helpers";
let h: Harness;
afterEach(() => h?.close());
async function queuedTurn() {
  h = makeHarness({ gw: () => ({}) });
  const [account] = await seedAccounts(h, ["Mây"]);
  const conv = h.repo.ensureChatConversation(account, "gw:edge-test", null);
  const job = h.coord.createChatJob({ prompt: "Test turn", referenceIds: [], accountPref: account, clientRequestId: "edge-1", conversationId: conv });
  return { job, conv };
}
it("recovery keeps needs_review reserved", async () => {
  const { job, conv } = await queuedTurn();
  h.repo.updateJob(job, { state: "needs_review" }, h.clock.t);
  h.coord.recover();
  expect(h.repo.busyConversations()).toEqual({ [conv]: job });
});
it("recovery clears an orphaned reservation without touching live ones", async () => {
  const { job, conv } = await queuedTurn();
  h.repo.db.prepare("UPDATE muse_conversations SET busy_job_id=? WHERE id=?").run("missing-job", conv);
  expect(h.repo.releaseFinishedConversationTurns()).toBe(1);
  expect(h.repo.reserveConversationTurn(conv, job)).toBe(true);
  expect(h.repo.releaseFinishedConversationTurns()).toBe(0);
  expect(h.repo.busyConversations()).toEqual({ [conv]: job });
});
it("late cleanup of an old job never releases a newer turn", async () => {
  const { job, conv } = await queuedTurn();
  h.coord.cancelJob(job);
  const next = h.coord.createChatJob({ prompt: "New turn", referenceIds: [], accountPref: "auto", clientRequestId: "edge-2", conversationId: conv });
  h.repo.releaseConversationTurn(job);
  expect(h.repo.busyConversations()).toEqual({ [conv]: next });
});
