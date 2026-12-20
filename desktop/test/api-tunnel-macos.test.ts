import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { TUNNEL_BINARIES } from "../src/shared/api/constants";
import { defaultProcessPath, freePort, sha256File } from "../src/main/api/childProc";
import { TunnelManager, type TunnelDeps } from "../src/main/api/tunnel";

// macOS CI check for the built-in tunnel on Apple silicon (issue #36). Runs only when MUSE_MAC_TUNNEL_CHECK=1, on a
// darwin-arm64 machine (the macOS runner sets it; elsewhere the file is skipped). Needs Internet for one download from
// Cloudflare's GitHub release; it never asks Cloudflare for a tunnel: the processes it starts only listen on 127.0.0.1.

const CHECK = process.env.MUSE_MAC_TUNNEL_CHECK === "1";
const RUN = CHECK && process.platform === "darwin" && process.arch === "arm64";
const PIN = TUNNEL_BINARIES["darwin-arm64"];

const dir = RUN ? fs.mkdtempSync(path.join(os.tmpdir(), "muse-mac-tunnel-")) : "";
const started: ChildProcess[] = [];
afterAll(() => {
  for (const c of started) if (c.exitCode === null && c.signalCode === null) c.kill("SIGKILL");
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

const fetches: string[] = [];
const countingFetch = ((input: string | URL, init?: RequestInit) => {
  fetches.push(String(input));
  return fetch(input, init);
}) as typeof fetch;

function manager(extra: Partial<TunnelDeps> = {}): TunnelManager {
  return new TunnelManager({ binDir: dir, binary: PIN, instanceId: "mac-ci", fetch: countingFetch, log: () => undefined, onChange: () => undefined, ...extra });
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const real = (p: string) => fs.realpathSync.native(p);
async function until(fn: () => boolean, ms = 10_000): Promise<void> {
  const end = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > end) throw new Error("timeout");
    await new Promise((r) => setTimeout(r, 50));
  }
}
/** A real cloudflared that only listens on loopback and needs no Cloudflare account or network. */
const offlineArgs = (port: number) => ["access", "tcp", "--hostname", "muse4ai-ci.invalid", "--url", `127.0.0.1:${port}`];

describe.runIf(CHECK)("macOS tunnel helper (cloudflared)", () => {
  it("this check is running on Apple silicon (it must not pass by being skipped)", () => {
    expect(`${process.platform}-${process.arch}`).toBe("darwin-arm64");
    expect(PIN?.archive).toBeTruthy();
  });

  it.runIf(RUN)(
    "downloads the pinned .tgz, verifies the archive and the program inside, and the program runs",
    async () => {
      const t = manager();
      const exe = await t.ensureBinary(0);
      expect(exe).toBe(path.join(dir, PIN.file));
      expect(await sha256File(exe)).toBe(PIN.sha256);
      expect(fs.statSync(exe).size).toBe(PIN.archive!.entryBytes);
      expect(fs.statSync(exe).mode & 0o777).toBe(0o755);
      expect(fs.readdirSync(dir)).toEqual([PIN.file]); // no archive or .part left behind
      expect(fetches).toEqual([PIN.url]);

      const out = await new Promise<string>((resolve, reject) =>
        execFile(exe, ["--version"], { timeout: 30_000 }, (err, stdout, stderr) => (err ? reject(err) : resolve(`${stdout}${stderr}`))),
      );
      expect(out).toMatch(/cloudflared version 2026\.10\.4\b/);

      // Already there and still matching: the next start downloads nothing.
      await manager().ensureBinary(0);
      expect(fetches).toHaveLength(1);
    },
    300_000,
  );

  it.runIf(RUN)(
    "a leftover from a crashed run is stopped only when PID and program both match; another process is never touched",
    async () => {
      const exe = path.join(dir, PIN.file);
      const decoy = spawn("/bin/sleep", ["300"], { stdio: "ignore" });
      const leftover = spawn(exe, offlineArgs(await freePort()), { stdio: "ignore" });
      started.push(decoy, leftover);
      await new Promise((r) => setTimeout(r, 1500));
      expect(alive(decoy.pid!)).toBe(true);
      expect(alive(leftover.pid!)).toBe(true);

      // macOS has no /proc: the app reads the program's path through lsof.
      expect(real((await defaultProcessPath(leftover.pid!))!)).toBe(real(exe));
      expect(real((await defaultProcessPath(decoy.pid!))!)).toBe(real("/bin/sleep"));

      const pidFile = path.join(dir, "tunnel.pid");
      // A record whose PID now belongs to another program (PID reuse): kept.
      fs.writeFileSync(pidFile, JSON.stringify({ pid: decoy.pid, exe }));
      expect(await manager().cleanupOrphan()).toBe("kept");
      expect(alive(decoy.pid!)).toBe(true);

      // Our own leftover: stopped. The other process is still running.
      fs.writeFileSync(pidFile, JSON.stringify({ pid: leftover.pid, exe }));
      expect(await manager().cleanupOrphan()).toBe("killed");
      await until(() => leftover.exitCode !== null || leftover.signalCode !== null);
      expect(alive(decoy.pid!)).toBe(true);
      expect(fs.existsSync(pidFile)).toBe(false);
      decoy.kill();
    },
    60_000,
  );

  it.runIf(RUN)(
    "the process a run starts is the one Stop ends, within the stop time; nothing else is touched",
    async () => {
      const exe = path.join(dir, PIN.file);
      const decoy = spawn("/bin/sleep", ["300"], { stdio: "ignore" });
      started.push(decoy);
      const port = await freePort();
      // The manager's own spawn, with the real pinned program; only the arguments are swapped so CI asks Cloudflare
      // for no tunnel. Environment, PID file, stop and kill are the production code paths.
      const t = manager({
        onlineTimeoutMs: 120_000,
        spawn: ((cmd: string, _args: string[], opts: Parameters<typeof spawn>[2]) => {
          const c = spawn(cmd, offlineArgs(port), opts);
          started.push(c);
          return c;
        }) as unknown as TunnelDeps["spawn"],
      });
      t.start({ mode: "quick", originPort: port });
      await until(() => t.childPid() !== null, 30_000);
      const pid = t.childPid()!;
      await new Promise((r) => setTimeout(r, 1500));
      expect(alive(pid)).toBe(true);
      expect(JSON.parse(fs.readFileSync(path.join(dir, "tunnel.pid"), "utf8"))).toMatchObject({ pid, exe });
      expect(real((await defaultProcessPath(pid))!)).toBe(real(exe));

      const t0 = Date.now();
      await t.stop();
      expect(Date.now() - t0).toBeLessThan(3_500);
      expect(alive(pid)).toBe(false);
      expect(fs.existsSync(path.join(dir, "tunnel.pid"))).toBe(false);
      expect(t.getStatus().state).toBe("off");
      expect(alive(decoy.pid!)).toBe(true);
      decoy.kill();
    },
    60_000,
  );
});
