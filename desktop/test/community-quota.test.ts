import { describe, expect, it } from "vitest";
import { parseQuota } from "../src/main/adapter/muse/driver";
import { quotaBlock, quotaView, parseTokenAmount } from "../src/shared/quota";
import { TEXT } from "../src/main/adapter/muse/selectors";

const now = new Date(2026, 11, 20, 12).getTime();
const panel = "使用情况\n免费版\n已使用 100%\n周限额重置时间：12月23日\n额外的使用额度\n已使用 1%（剩余 59 亿个词元）\n从不过期\n升级";
describe("Issue #36 Chinese quota", () => {
  it("reads the exact reported panel without blocking additional tokens", () => {
    const q = parseQuota(panel, now);
    expect(q).toMatchObject({ plan: "免费版", usedPercent: 100, resetsOn: "12月23日", resetAt: new Date(2026, 11, 23).getTime(), additional: { usedPercent: 1, remainingApprox: 5_900_000_000, expiryLabel: "从不过期" } });
    expect(quotaView(q, now).tier).toBe("additional");
    expect(quotaBlock(q, now)).toBeNull();
  });
  it("unknown wording after the weekly data stays unknown, not exhausted", () => {
    const q = parseQuota(panel.replace("额外的使用额度", "备用余额").replace("已使用 1%（剩余 59 亿个词元）", "尚有余额"), now);
    expect(q.additional).toBeUndefined();
    expect(quotaView(q, now).tier).toBe("weekly_full");
    expect(quotaBlock(q, now)).toBeNull();
  });
  it("a recognized section with unreadable balance stays unknown", () => {
    const q = parseQuota("使用情况\n免费版\n已使用 100%\n额外的使用额度\n余额加载中\n升级", now);
    expect(q.additional).toMatchObject({ usedPercent: null, remainingApprox: null });
    expect(quotaView(q, now).tier).toBe("weekly_full");
    expect(quotaBlock(q, now)).toBeNull();
  });
  it("explicitly absent and used-up tokens still block", () => {
    const absent = parseQuota("使用情况\n免费版\n已使用 100%\n周限额重置时间：12月23日\n升级", now);
    expect(absent.additional).toBeNull();
    expect(quotaBlock(absent, now)?.until).toBe(new Date(2026, 11, 23).getTime());
    expect(quotaView(parseQuota(panel.replace("已使用 1%（剩余 59 亿个词元）", "已使用 100%（剩余 0 个词元）"), now), now).tier).toBe("exhausted");
  });
  it("Chinese token units and upgrade labels do not rely on CJK word boundaries", () => {
    expect(parseTokenAmount("剩余 59 亿个词元")).toBe(5_900_000_000);
    expect(parseTokenAmount("剩餘 1.2 萬個詞元")).toBe(12_000);
    expect(TEXT.quotaStop.test("升级")).toBe(true);
    expect(TEXT.quotaStop.test("升級")).toBe(true);
  });
});
