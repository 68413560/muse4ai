// Builds the experimental macOS archive: Muse4AI-<version>-mac-<arch>.zip + .sha256 (arch: arm64, or x64 with
// MAC_ARCH=x64). Usage: node scripts/package-mac.mjs   (run `npm run build` first; needs macOS or Linux with `zip`)
//
// Layout of the archive (one top folder named like the archive):
//   Muse4AI.app                  the app; the command line is Muse4AI.app/Contents/Resources/cli/muse4ai
//   Install Muse4AI.command      copies the app to /Applications, clears the quarantine, signs it ad hoc, opens it
//   README.txt
// Signing (scripts/mac-signing.mjs): with the five MAC_* signing values in the environment the app is signed with the
// Developer ID certificate under the hardened runtime, notarized by Apple and stapled, and the build fails if any of
// that fails. With none of them it is signed ad hoc on macOS, as before, so the archive starts as it is; built
// elsewhere, the install script signs it on the user's Mac. An archive that is published is always built on macOS:
// on a CI runner this script refuses to build anywhere else.
import { packager } from "@electron/packager";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { icnsFromPng } from "./mac-icns.mjs";
import { developerIdIdentity, readmeFor, signingPlan } from "./mac-signing.mjs";

if (process.platform === "win32") throw new Error("package:mac needs macOS or Linux: the archive carries file modes and symbolic links");
// A zip made on Linux is not signed and does not start on Apple silicon until the install script signs it: fine for
// looking inside it on a developer's machine, never for an archive a release job would hand out.
if (process.platform !== "darwin" && process.env.CI) throw new Error("package:mac on a CI runner needs macOS: an archive built elsewhere is not signed");

const plan = signingPlan(process.env);
if (plan.mode === "developer-id" && process.platform !== "darwin") throw new Error("Developer ID signing and notarization need macOS");

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const arch = process.env.MAC_ARCH || "arm64";
if (!["arm64", "x64"].includes(arch)) throw new Error(`MAC_ARCH must be arm64 or x64, not ${arch}`);
const out = path.join(root, "release");
const work = path.join(out, `mac-work-${arch}`);
const name = `Muse4AI-${version}-mac-${arch}`;
const archive = path.join(out, `${name}.zip`);

// Only this script's own output is cleared: Windows and Linux packages built before stay in release/.
fs.rmSync(work, { recursive: true, force: true });
for (const f of [archive, `${archive}.sha256`]) fs.rmSync(f, { force: true });
fs.mkdirSync(work, { recursive: true });

for (const f of ["dist/main/main.cjs", "dist/main/preload.cjs", "dist/renderer/index.html", "dist/renderer/probe.html"]) {
  if (!fs.existsSync(path.join(root, f))) throw new Error(`Missing ${f} — run npm run build first`);
}

// The command line ships beside the app, outside the asar, as Contents/Resources/cli (same as Linux).
const cliStage = path.join(work, "cli-stage", "cli");
fs.mkdirSync(cliStage, { recursive: true });
for (const f of ["muse4ai.mjs", "muse4ai"]) {
  fs.writeFileSync(path.join(cliStage, f), fs.readFileSync(path.join(root, "cli", f), "utf8").replace(/\r\n/g, "\n"), { mode: 0o755 });
}
const cliVersion = /^export const VERSION = "([^"]+)";$/m.exec(fs.readFileSync(path.join(cliStage, "muse4ai.mjs"), "utf8"))?.[1];
if (cliVersion !== version) throw new Error(`cli/muse4ai.mjs says version ${cliVersion}, package.json says ${version}`);

const icns = path.join(work, "icon.icns");
fs.writeFileSync(icns, icnsFromPng(fs.readFileSync(path.join(root, "resources", "icon.png"))));

// The certificate goes into a keychain of its own that exists only for this build.
const secrets = plan.mode === "developer-id" ? fs.mkdtempSync(path.join(os.tmpdir(), "muse4ai-sign-")) : null;
let originalKeychains = null;
const keychain = secrets ? path.join(secrets, "build.keychain-db") : null;
const sh = (cmd, args, opts = {}) => {
  try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...opts }); }
  catch { throw new Error(`${cmd} failed during macOS signing. See the tool output above; command arguments are withheld.`); }
};
let identity = null;
const dropSecrets = () => {
  if (!secrets) return;
  try { execFileSync("security", ["delete-keychain", keychain], { stdio: "ignore" }); } catch { /* never created */ }
  if (originalKeychains) {
    try { execFileSync("security", ["list-keychains", "-d", "user", "-s", ...originalKeychains], { stdio: "ignore" }); } catch { /* runner cleanup still removes private files */ }
  }
  fs.rmSync(secrets, { recursive: true, force: true });
};
process.on("exit", dropSecrets);
if (secrets) {
  const pw = randomBytes(32).toString("hex");
  const p12 = path.join(secrets, "cert.p12");
  fs.writeFileSync(p12, plan.p12, { mode: 0o600 });
  sh("security", ["create-keychain", "-p", pw, keychain]);
  sh("security", ["set-keychain-settings", "-lut", "21600", keychain]);
  sh("security", ["unlock-keychain", "-p", pw, keychain]);
  sh("security", ["import", p12, "-k", keychain, "-P", plan.p12Password, "-f", "pkcs12", "-T", "/usr/bin/codesign"]);
  fs.rmSync(p12);
  sh("security", ["set-key-partition-list", "-S", "apple-tool:,apple:", "-s", "-k", pw, keychain], { stdio: ["ignore", "ignore", "inherit"] });
  // codesign looks only in the keychains on the search list: ours goes in front of the ones already there.
  const listed = sh("security", ["list-keychains", "-d", "user"]).split("\n").map((l) => l.trim().replace(/^"|"$/g, "")).filter(Boolean);
  originalKeychains = listed;
  sh("security", ["list-keychains", "-d", "user", "-s", keychain, ...listed]);
  identity = developerIdIdentity(sh("security", ["find-identity", "-v", "-p", "codesigning", keychain]));
  console.log(`package:mac: signing as ${identity}`);
}

const keep = [/^\/package\.json$/, /^\/dist(\/|$)/, /^\/resources(\/|$)/, /^\/LICENSES(\/|$)/];
const [outDir] = await packager({
  dir: root,
  name: "Muse4AI",
  platform: "darwin",
  arch,
  out: path.join(work, "pkg"),
  overwrite: true,
  asar: true,
  prune: false,
  icon: icns,
  appVersion: version,
  // CFBundleVersion takes numbers only ("2.1.1"); the full version, with its beta number, is the one people see.
  buildVersion: version.replace(/-.*$/, ""),
  // Said in the app's own words instead of Electron's "This app needs access to …": the app never asks by itself.
  usageDescription: {
    Camera: "Muse4AI does not use the camera itself. A Muse page you open in it may ask for it.",
    Microphone: "Muse4AI does not use the microphone itself. A Muse page you open in it may ask for it, for example for voice input.",
  },
  // The same identity as the Windows AppUserModelID (AUMID in src/main/main.ts).
  appBundleId: "vn.musestudio.app",
  appCategoryType: "public.app-category.productivity",
  appCopyright: "© 2026 Andrew Babo",
  darwinDarkModeSupport: true,
  extraResource: ["resources/icon.png", "resources/tray.png", "LICENSES/muse2api.txt", "LICENSES/VibesAI-api.txt"].map((p) => path.join(root, p)).concat(cliStage),
  // Without continueOnError: false the packager only warns when signing fails and hands back an unsigned app.
  ...(identity ? { osxSign: { identity, keychain, continueOnError: false, optionsForFile: () => ({ hardenedRuntime: true, entitlements: path.join(root, "macos", "entitlements.plist") }) } } : {}),
  ignore: (p) => p !== "" && !keep.some((re) => re.test(p.replaceAll("\\", "/"))) && !/^\/(dist|resources|LICENSES)$/.test(p),
});

const top = path.join(work, name);
fs.mkdirSync(top);
const app = path.join(top, "Muse4AI.app");
fs.renameSync(path.join(outDir, "Muse4AI.app"), app);
const put = (from, to, mode, edit = (t) => t) => fs.writeFileSync(path.join(top, to), edit(fs.readFileSync(path.join(root, "macos", from), "utf8").replace(/\r\n/g, "\n")), { mode });
put("install.command", "Install Muse4AI.command", 0o755);
put("README.txt", "README.txt", 0o644, (t) => readmeFor(t, plan.mode));
fs.chmodSync(path.join(top, "Install Muse4AI.command"), 0o755);

const contents = path.join(app, "Contents");
for (const [f, exec] of [["MacOS/Muse4AI", true], ["Resources/cli/muse4ai", true], ["Resources/cli/muse4ai.mjs", false], ["Resources/app.asar", false], ["Resources/electron.icns", false], ["Resources/tray.png", false], ["Info.plist", false]]) {
  const st = fs.statSync(path.join(contents, f));
  if (!st.isFile()) throw new Error(`The packaged app has no ${f}`);
  if (exec && !(st.mode & 0o100)) throw new Error(`${f} is not executable in the packaged app`);
}
// The packager copies the icon in as Resources/electron.icns, the name Info.plist's CFBundleIconFile points to.
if (!fs.readFileSync(path.join(contents, "Resources", "electron.icns")).equals(fs.readFileSync(icns))) {
  throw new Error("The packaged app does not carry the Muse4AI icon");
}

if (plan.mode === "developer-id") {
  execFileSync("codesign", ["--verify", "--deep", "--strict", app], { stdio: "inherit" });
  // codesign -dv writes to stderr. The team has to be the certificate's: an ad hoc signature says "not set".
  const team = /^TeamIdentifier=(.+)$/m.exec(sh("sh", ["-c", `codesign -dv --verbose=2 "$1" 2>&1`, "sh", app]))?.[1];
  if (!team || team === "not set" || !identity.endsWith(`(${team})`)) throw new Error(`The app is not signed by ${identity} (TeamIdentifier=${team})`);
  // Apple checks a zip of the app; the ticket it issues is then stapled into the app itself, so the first start
  // works without a connection, and the archive is made only after that.
  const key = path.join(secrets, `AuthKey_${plan.notaryKeyId}.p8`);
  fs.writeFileSync(key, plan.notaryKey, { mode: 0o600 });
  const upload = path.join(secrets, "notarize.zip");
  execFileSync("ditto", ["-c", "-k", "--keepParent", app, upload], { stdio: "inherit" });
  const auth = ["--key", key, "--key-id", plan.notaryKeyId, "--issuer", plan.notaryIssuer];
  const result = JSON.parse(sh("xcrun", ["notarytool", "submit", upload, ...auth, "--wait", "--timeout", "30m", "--output-format", "json"]));
  if (result.status !== "Accepted") {
    try { console.error(sh("xcrun", ["notarytool", "log", result.id, ...auth])); } catch { /* the status below is the error */ }
    throw new Error(`Apple did not notarize the app: ${result.status} (submission ${result.id})`);
  }
  execFileSync("xcrun", ["stapler", "staple", app], { stdio: "inherit" });
  execFileSync("xcrun", ["stapler", "validate", app], { stdio: "inherit" });
  execFileSync("spctl", ["--assess", "--type", "execute", "-vv", app], { stdio: "inherit" });
  execFileSync("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", top, archive], { stdio: "inherit" });
} else if (process.platform === "darwin") {
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", app], { stdio: "inherit" });
  execFileSync("codesign", ["--verify", "--deep", "--strict", app], { stdio: "inherit" });
  // ditto keeps the framework symlinks, file modes and extended attributes the way Finder's own Compress does.
  execFileSync("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", top, archive], { stdio: "inherit" });
} else {
  console.warn("package:mac: built off macOS, so this archive is NOT signed; the install script signs it on the Mac. Do not publish it.");
  // -y stores the frameworks' symbolic links as links (Electron's frameworks do not start without them).
  execFileSync("zip", ["-q", "-r", "-y", "-X", archive, name], { cwd: work, stdio: "inherit" });
}
const sha = createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
// `shasum -a 256 -c` reads exactly this: lower-case digest, two spaces, the file name.
fs.writeFileSync(`${archive}.sha256`, `${sha}  ${path.basename(archive)}\n`);
// The workflow reads this to tell the smoke test and the release notes which kind of build it is.
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `signing=${plan.mode}\n`);
console.log(JSON.stringify({ archive, sha256: sha, bytes: fs.statSync(archive).size, app, signing: plan.mode, identity }, null, 2));
