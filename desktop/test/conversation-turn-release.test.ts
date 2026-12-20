import { afterEach, describe, expect, it } from "vitest";
import { makeHarness, seedAccounts, type Harness } from "./helpers";
import { makeApi, type ApiRig } from "./apiHelpers";

// R85 — a chat turn holds its conversation only while it runs: once the job has ended (completed, failed or
// cancelled) the next turn may be sent, and a turn left held by an ended job is freed when the app starts.

let h: Harness;
let rig: ApiRig | null = null;
afterEach(async () => {
  await rig?.close();
  rig = null;
  h?.close();
});

async function untilJob(id: string, status: string[]) {
  const end = Date.now() + 5_000;
  for (;;) {
    h.coord.runScheduler();
    const r = await rig!.req("GET", `/v1/jobs/${id}`, { token: rig!.gen });
    if (status.includes(r.json.status) || Date.now() > end) return r;
    await new Promise((res) => setTimeout(res, 15));
  }
}

/** One finished turn on Mây, so there is a conversation to continue; later turns take `nextMs` to be answered. */
async function conversation(nextMs: number) {
  h = makeHarness({ gw: () => ({ completeMs: 10 }) });
  const [may] = await seedAccounts(h, ["Mây"]);
  rig = await makeApi(h);
  const first = await rig.req("POST", "/v1/jobs", { token: rig.gen, json: { kind: "chat", prompt: "Lượt 1", account: "Mây" } });
  const done = await untilJob(first.json.jobs[0].id, ["succeeded"]);
  expect(done.json.status).toBe("succeeded");
  h.gwCfg(may).completeMs = nextMs;
  return done.json.conversation_id as string;
}

const send = (conv: string, prompt: string) => rig!.req("POST", "/v1/jobs", { token: rig!.gen, json: { kind: "chat", prompt, conversation_id: conv } });

describe("conversation turn is released when its job ends", () => {
  it("a turn cancelled while Muse answers no longer blocks the conversation", async () => {
    const conv = await conversation(60_000);
    const t2 = await send(conv, "Lượt 2");
    expect(t2.status).toBe(202);
    for (let i = 0; i < 250 && !["submitted", "generating"].includes(h.repo.getJob(t2.json.jobs[0].id)!.state); i++) {
      h.coord.runScheduler();
      await new Promise((res) => setTimeout(res, 20));
    }
    expect(["submitted", "generating"]).toContain(h.repo.getJob(t2.json.jobs[0].id)!.state);
    const cancel = await rig!.req("POST", `/v1/jobs/${t2.json.jobs[0].id}/cancel`, { token: rig!.gen });
    expect(cancel.status).toBe(200);
    expect(h.coord.snapshot().busyConversations).toEqual({});
    const t3 = await send(conv, "Lượt 3");
    expect(t3.status).toBe(202);
    expect((await rig!.req("GET", `/v1/conversations/${conv}`, { token: rig!.gen })).json.busy).toBe(true);
  });

  it("a turn cancelled while still queued frees the conversation too", async () => {
    const conv = await conversation(10);
    const t2 = await send(conv, "Lượt 2"); // the scheduler is not run: the job stays queued
    expect(h.repo.getJob(t2.json.jobs[0].id)!.state).toBe("queued");
    await rig!.req("POST", `/v1/jobs/${t2.json.jobs[0].id}/cancel`, { token: rig!.gen });
    expect((await send(conv, "Lượt 3")).status).toBe(202);
  });

  it("retrying a cancelled turn takes the conversation again, and is refused while another turn holds it", async () => {
    const conv = await conversation(60_000);
    const t2 = await send(conv, "Lượt 2");
    const id2 = t2.json.jobs[0].id as string;
    await rig!.req("POST", `/v1/jobs/${id2}/cancel`, { token: rig!.gen });
    const t3 = await send(conv, "Lượt 3");
    expect(t3.status).toBe(202);
    expect(() => h.coord.retryJob(id2)).toThrow(expect.objectContaining({ code: "conversation_busy" }));
    expect(h.repo.getJob(id2)!.state).toBe("cancelled");
    const cancelled3 = await rig!.req("POST", `/v1/jobs/${t3.json.jobs[0].id}/cancel`, { token: rig!.gen });
    expect(cancelled3.status, JSON.stringify(cancelled3.json)).toBe(200);
    expect(h.repo.getJob(t3.json.jobs[0].id)!.state).toBe("cancelled");
    expect(h.coord.snapshot().busyConversations).toEqual({});
    expect(h.coord.retryJob(id2).state).toBe("queued");
    expect(h.coord.snapshot().busyConversations).toEqual({ [conv]: id2 });
    expect((await send(conv, "Lượt 4")).status).toBe(409);
  });

  it("on start, a turn still held by an ended job is freed; one held by an unfinished job is kept", async () => {
    const conv = await conversation(60_000);
    const t2 = await send(conv, "Lượt 2");
    const id2 = t2.json.jobs[0].id as string;
    await rig!.req("POST", `/v1/jobs/${id2}/cancel`, { token: rig!.gen });
    // What a store written by an earlier version holds after such a cancel.
    h.repo.db.prepare("UPDATE muse_conversations SET busy_job_id=? WHERE id=?").run(id2, conv);
    expect((await send(conv, "Lượt 3")).json.code).toBe("conversation_busy");
    h.coord.recover();
    expect(h.coord.snapshot().busyConversations).toEqual({});
    const t3 = await send(conv, "Lượt 3");
    expect(t3.status).toBe(202);
    h.coord.recover();
    expect(h.coord.snapshot().busyConversations).toEqual({ [conv]: t3.json.jobs[0].id });
  });
});
