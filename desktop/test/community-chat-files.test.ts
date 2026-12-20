import { afterEach, describe, expect, it, vi } from "vitest";
import { makeHarness, seedAccounts, type Harness } from "./helpers";
import { makeApi, fixtureMedia, type ApiRig } from "./apiHelpers";
import { FakeHttpChannel } from "../src/main/adapter/fakeGateway";
import type { GwFile } from "../src/shared/gateway/events";
let h: Harness;
let rig: ApiRig;
afterEach(async () => { vi.restoreAllMocks(); await rig?.close(); h?.close(); });
async function done(id: string) {
  for (let i = 0; i < 350; i++) {
    h.coord.runScheduler();
    const r = await rig.req("GET", `/v1/jobs/${id}`, { token: rig.gen });
    if (["succeeded", "failed", "needs_review"].includes(r.json.status)) return r.json;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw new Error("chat job did not finish");
}
describe("Issue #36 files from older chat turns", () => {
  it.each(["history", "stream"])("does not return an old PNG reattached by %s", async (via) => {
    h = makeHarness({ gw: () => ({ reply: (_p, _i, n) => n === 0 ? { text: "Ảnh đầu", files: [{ name: "old.png", mime: "image/png", bytes: fixtureMedia("image", 1) }] } : { text: "Câu trả lời mới" } }) });
    await seedAccounts(h, ["Mây"]); rig = await makeApi(h);
    let old: GwFile | undefined;
    const history = FakeHttpChannel.prototype.history;
    vi.spyOn(FakeHttpChannel.prototype, "history").mockImplementation(async function (this: FakeHttpChannel, sid) {
      const hist = await history.call(this, sid);
      old ??= hist.turns[0]?.files[0];
      if (via === "history" && hist.turns.length > 1 && old) hist.turns[hist.turns.length - 1].files.push(old);
      return hist;
    });
    const poll = FakeHttpChannel.prototype.poll;
    vi.spyOn(FakeHttpChannel.prototype, "poll").mockImplementation(async function (this: FakeHttpChannel) {
      const p = await poll.call(this);
      if (via === "stream" && old) for (const e of [...p.events]) if (e.kind === "status") p.events.push({ ...e, kind: "files", files: [old] });
      return p;
    });
    const first = await rig.req("POST", "/v1/jobs", { token: rig.gen, json: { kind: "chat", prompt: "Lượt đầu", account: "Mây" } });
    const a = await done(first.json.jobs[0].id);
    expect(a.outputs).toHaveLength(1);
    const next = await rig.req("POST", "/v1/jobs", { token: rig.gen, json: { kind: "chat", prompt: "Chỉ trả lời bằng chữ", conversation_id: a.conversation_id } });
    const b = await done(next.json.jobs[0].id);
    expect(b).toMatchObject({ status: "succeeded", result: { text: "Câu trả lời mới" }, outputs: [] });
  });
  it("keeps a genuinely edited file at an old workspace path", async () => {
    h = makeHarness({ gw: () => ({ reply: (_p, _i, n) => n === 0 ? { text: "Ảnh đầu", files: [{ name: "same.png", mime: "image/png", bytes: fixtureMedia("image", 1) }] } : { text: "Đã sửa ảnh" } }) });
    await seedAccounts(h, ["Mây"]); rig = await makeApi(h);
    let old: GwFile | undefined; let edited = false;
    const history = FakeHttpChannel.prototype.history;
    vi.spyOn(FakeHttpChannel.prototype, "history").mockImplementation(async function (this: FakeHttpChannel, sid) {
      const hist = await history.call(this, sid); old ??= hist.turns[0]?.files[0];
      if (hist.turns.length > 1 && old) { edited = true; hist.turns[hist.turns.length - 1].files.push({ ...old, byteLen: fixtureMedia("image", 2).length }); }
      return hist;
    });
    const fetch = FakeHttpChannel.prototype.fetchFile;
    vi.spyOn(FakeHttpChannel.prototype, "fetchFile").mockImplementation(async function (this: FakeHttpChannel, path, max) {
      if (edited && path === old?.path) return { data: fixtureMedia("image", 2), contentType: "image/png" };
      return fetch.call(this, path, max);
    });
    const first = await rig.req("POST", "/v1/jobs", { token: rig.gen, json: { kind: "chat", prompt: "Lượt đầu", account: "Mây" } });
    const a = await done(first.json.jobs[0].id);
    const next = await rig.req("POST", "/v1/jobs", { token: rig.gen, json: { kind: "chat", prompt: "Sửa ảnh", conversation_id: a.conversation_id } });
    const b = await done(next.json.jobs[0].id);
    expect(b.status).toBe("succeeded"); expect(b.outputs).toHaveLength(1);
    expect(b.outputs[0].sha256).not.toBe(a.outputs[0].sha256);
  });
});
