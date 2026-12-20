import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { appMenuRoles, trayScaleFactor } from "../src/shared/platform";
// @ts-expect-error Plain JavaScript build helper is intentionally outside the app tsconfig.
import { icnsFromPng, pngSize } from "../scripts/mac-icns.mjs";

// Experimental macOS build (issue #29). Windows and Linux keep what they had; macOS gets the menus that make
// ⌘C/⌘V/⌘Q work, a sharp menu-bar icon and an .icns made from the app's own icon.png at packaging time.

describe("macOS window and tray rules", () => {
  it("only macOS gets an application menu (App, Edit, Window); Windows and Linux keep none", () => {
    expect(appMenuRoles("darwin")).toEqual(["appMenu", "editMenu", "windowMenu"]);
    expect(appMenuRoles("win32")).toBeNull();
    expect(appMenuRoles("linux")).toBeNull();
  });
  it("the 32×32 tray picture is read at 2× on macOS only", () => {
    expect(trayScaleFactor("darwin")).toBe(2);
    expect(trayScaleFactor("win32")).toBe(1);
    expect(trayScaleFactor("linux")).toBe(1);
  });
});

describe("macOS app icon (.icns) from resources/icon.png", () => {
  const png = fs.readFileSync(path.resolve(__dirname, "../resources/icon.png"));

  it("wraps the 1024×1024 icon.png as one ic10 entry with correct lengths", () => {
    expect(pngSize(png)).toEqual({ width: 1024, height: 1024 });
    const icns: Buffer = icnsFromPng(png);
    expect(icns.subarray(0, 4).toString("latin1")).toBe("icns");
    expect(icns.readUInt32BE(4)).toBe(icns.length);
    expect(icns.subarray(8, 12).toString("latin1")).toBe("ic10");
    expect(icns.readUInt32BE(12)).toBe(png.length + 8);
    expect(icns.subarray(16).equals(png)).toBe(true);
  });

  it("refuses a file that is not a PNG, or a size macOS has no icon slot for", () => {
    expect(() => icnsFromPng(Buffer.from("not a png at all, just text"))).toThrow();
    const odd = Buffer.from(png);
    odd.writeUInt32BE(1000, 16); // IHDR width
    odd.writeUInt32BE(1000, 20); // IHDR height
    expect(() => icnsFromPng(odd)).toThrow();
    const wide = Buffer.from(png);
    wide.writeUInt32BE(512, 20);
    expect(() => icnsFromPng(wide)).toThrow();
  });
});

// @ts-expect-error Plain JavaScript packaging helper is outside the app tsconfig.
import { developerIdIdentity, readmeFor, signingPlan, SIGNING_VARS } from "../scripts/mac-signing.mjs";

describe("macOS signing release rules", () => {
  const signingVars: string[] = SIGNING_VARS;
  const credentials = Object.fromEntries(signingVars.map((k) => [k, "configured"]));
  const identity = '  1) ' + "A".repeat(40) + ' "Developer ID Application: Test Owner (ABC1234567)"\n     1 valid identities found';
  it("keeps the preview ad hoc when no Apple credentials exist", () => {
    expect(signingPlan({})).toEqual({ mode: "adhoc" });
    expect(signingPlan({ MAC_CERT_PASSWORD: "  " })).toEqual({ mode: "adhoc" });
  });
  it.each(signingVars)("refuses partially configured signing when %s is missing", (key) => {
    const partial = { ...credentials };
    delete partial[key];
    expect(() => signingPlan(partial)).toThrow(key);
  });
  it("selects Developer ID signing only with all credentials", () => {
    expect(signingPlan(credentials).mode).toBe("developer-id");
  });
  it("accepts exactly one Developer ID Application identity", () => {
    expect(developerIdIdentity(identity)).toBe("Developer ID Application: Test Owner (ABC1234567)");
    expect(() => developerIdIdentity(identity.replace("Developer ID Application:", "Apple Development:"))).toThrow();
    expect(() => developerIdIdentity(identity + "\n" + identity)).toThrow();
  });
  it("gives the signed archive matching instructions without telling people to re-sign it", () => {
    const template = fs.readFileSync(path.resolve(__dirname, "../macos/README.txt"), "utf8");
    const signed: string = readmeFor(template, "developer-id");
    const adhoc: string = readmeFor(template, "adhoc");
    expect(signed).toContain("signed with an Apple Developer ID and notarized");
    expect(signed).not.toContain("codesign --force");
    expect(signed).not.toContain("This build is NOT signed");
    expect(adhoc).toContain("This build is NOT signed");
    expect(adhoc).toContain("codesign --force");
    for (const text of [signed, adhoc]) {
      expect(text).not.toMatch(/^\[(adhoc|signed)\]/m);
      expect(text).toContain("We have not verified signing in to the real");
      expect(text).toContain("EXPERIMENTAL");
    }
  });
});


describe("macOS installer signature preservation", () => {
  it.runIf(process.platform !== "win32").each(["developer-id", "adhoc"])("%s installation preserves the correct signing path", (mode) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mac-installer-test-"));
    try {
      const bin = path.join(dir, "bin");
      const source = path.join(dir, "source");
      const app = path.join(source, "Muse4AI.app", "Contents");
      const apps = path.join(dir, "Applications");
      fs.mkdirSync(bin);
      for (const sub of ["MacOS", "Resources"]) fs.mkdirSync(path.join(app, sub), { recursive: true });
      fs.writeFileSync(path.join(app, "MacOS", "Muse4AI"), "#!/bin/bash\nexit 0\n", { mode: 0o755 });
      fs.writeFileSync(path.join(app, "Resources", "app.asar"), "fixture");
      fs.writeFileSync(path.join(app, "Info.plist"), "fixture");
      fs.copyFileSync(path.resolve(__dirname, "../macos/install.command"), path.join(source, "Install Muse4AI.command"));
      const tool = (name: string, text: string) => fs.writeFileSync(path.join(bin, name), "#!/bin/bash\n" + text, { mode: 0o755 });
      tool("pgrep", "exit 1\n");
      tool("ditto", 'cp -R "$1" "$2"\n');
      tool("xattr", "exit 0\n");
      tool("codesign", `if [ "$1" = "-dv" ]; then echo 'TeamIdentifier=${mode === "developer-id" ? "ABC1234567" : "not set"}' >&2; fi
if [ "$1" = "--force" ]; then echo resigned >> "$SIGN_LOG"; fi
exit 0
`);
      const log = path.join(dir, "signature-log");
      execFileSync("bash", [path.join(source, "Install Muse4AI.command")], { env: { ...process.env, PATH: bin + ":" + process.env.PATH, MUSE4AI_APPS_DIR: apps, MUSE4AI_NO_OPEN: "1", SIGN_LOG: log }, stdio: "pipe" });
      expect(fs.existsSync(path.join(apps, "Muse4AI.app", "Contents", "Resources", "app.asar"))).toBe(true);
      expect(fs.existsSync(log)).toBe(mode === "adhoc");
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
