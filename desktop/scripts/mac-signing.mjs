// Decides how the macOS archive is signed, from the environment alone, and picks the README lines that go with it.
// Kept apart from package-mac.mjs so the rules are tested on any machine (test/macos-package.test.ts).
//
// Developer ID signing + Apple notarization happen only when all five values are present (GitHub repository secrets):
//   MAC_CERT_P12_BASE64    the "Developer ID Application" certificate with its private key, exported as .p12, base64
//   MAC_CERT_PASSWORD      the password chosen when exporting that .p12
//   MAC_NOTARY_KEY_BASE64  an App Store Connect API key (.p8) allowed to notarize, base64
//   MAC_NOTARY_KEY_ID      that key's ID
//   MAC_NOTARY_ISSUER      the issuer ID shown beside the key
// None present: the archive is signed ad hoc, as before. Some but not all: the build stops, because a release that
// was meant to be signed must never go out unsigned without anyone noticing.
export const SIGNING_VARS = ["MAC_CERT_P12_BASE64", "MAC_CERT_PASSWORD", "MAC_NOTARY_KEY_BASE64", "MAC_NOTARY_KEY_ID", "MAC_NOTARY_ISSUER"];

export function signingPlan(env) {
  const has = (k) => typeof env[k] === "string" && env[k].trim() !== "";
  const present = SIGNING_VARS.filter(has);
  if (present.length === 0) return { mode: "adhoc" };
  const missing = SIGNING_VARS.filter((k) => !has(k));
  if (missing.length > 0) throw new Error(`macOS signing is half configured: ${missing.join(", ")} missing. Set all five or none.`);
  return {
    mode: "developer-id",
    p12: Buffer.from(env.MAC_CERT_P12_BASE64.trim(), "base64"),
    p12Password: env.MAC_CERT_PASSWORD,
    notaryKey: Buffer.from(env.MAC_NOTARY_KEY_BASE64.trim(), "base64"),
    notaryKeyId: env.MAC_NOTARY_KEY_ID.trim(),
    notaryIssuer: env.MAC_NOTARY_ISSUER.trim(),
  };
}

// The one "Developer ID Application" identity in the output of `security find-identity -v -p codesigning <keychain>`.
export function developerIdIdentity(findIdentityOutput) {
  const found = [...findIdentityOutput.matchAll(/^\s*\d+\)\s+[0-9A-F]{40}\s+"(Developer ID Application: [^"]+)"/gm)].map((m) => m[1]);
  if (found.length !== 1) throw new Error(`Expected one "Developer ID Application" certificate in the .p12, found ${found.length}. An "Apple Development" or "Mac App Distribution" certificate cannot sign a download.`);
  return found[0];
}

// README.txt carries both wordings: a line that starts with "[adhoc] " or "[signed] " is kept, without the tag, only
// in that build; a bare "[adhoc]" / "[signed]" line is an empty line of that build. Every other line is in both.
export function readmeFor(text, mode) {
  const mine = mode === "developer-id" ? "signed" : "adhoc";
  const out = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const m = /^\[(adhoc|signed)\](?: (.*))?$/.exec(line);
    if (!m) out.push(line);
    else if (m[1] === mine) out.push(m[2] ?? "");
  }
  return out.join("\n");
}
