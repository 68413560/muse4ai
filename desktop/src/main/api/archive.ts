import fs from "node:fs";
import { promisify } from "node:util";
import zlib from "node:zlib";

// Extracts one file from a release archive (ZIP on Windows, tar.gz on Linux) with node:zlib only —
// no PowerShell Expand-Archive (slow, silently empty on Server 2016) and no extra dependency (B27).

const inflateRaw = promisify(zlib.inflateRaw);
const gunzip = promisify(zlib.gunzip);

const matches = (name: string, entry: string) => name === entry || name.endsWith(`/${entry}`);

export async function extractZipEntry(buf: Buffer, entry: string): Promise<Buffer> {
  const min = Math.max(0, buf.length - 65_557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip archive");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error("corrupt zip central directory");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!matches(name, entry)) continue;
    if (compSize === 0xffffffff || size === 0xffffffff || local === 0xffffffff) throw new Error("zip64 not supported");
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error("corrupt zip local header");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + compSize);
    const out = method === 0 ? Buffer.from(data) : method === 8 ? await inflateRaw(data) : null;
    if (!out) throw new Error(`unsupported zip method ${method}`);
    if (out.length !== size) throw new Error("zip entry size mismatch");
    return out;
  }
  throw new Error(`${entry} not found in archive`);
}

export async function extractTarGzEntry(buf: Buffer, entry: string): Promise<Buffer> {
  const tar = await gunzip(buf);
  const cstr = (o: number, n: number) => {
    const s = tar.subarray(o, o + n);
    const z = s.indexOf(0);
    return s.toString("utf8", 0, z < 0 ? n : z);
  };
  let off = 0;
  while (off + 512 <= tar.length) {
    const header = tar.subarray(off, off + 512);
    if (header.every((b) => b === 0)) break;
    const name = cstr(off, 100);
    const size = parseInt(cstr(off + 124, 12).trim() || "0", 8);
    const type = String.fromCharCode(tar[off + 156] || 48);
    const prefix = cstr(off + 257, 6).startsWith("ustar") ? cstr(off + 345, 155) : "";
    const full = prefix ? `${prefix}/${name}` : name;
    if (!Number.isFinite(size) || size < 0) throw new Error("corrupt tar header");
    if ((type === "0" || type === "\0") && matches(full, entry)) return Buffer.from(tar.subarray(off + 512, off + 512 + size));
    off += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`${entry} not found in archive`);
}

/** Writes `entry` from `archive` to `dest`. */
export async function extractEntry(archive: string, entry: string, dest: string): Promise<void> {
  const buf = await fs.promises.readFile(archive);
  const data = /\.zip$/i.test(archive) ? await extractZipEntry(buf, entry) : await extractTarGzEntry(buf, entry);
  await fs.promises.writeFile(dest, data);
}

export interface StrictEntry {
  /** Exact path of the one file to take ("./" in front is accepted). */
  entry: string;
  /** Exact size of that file. */
  bytes: number;
}

/** Slack for tar headers, padding and a few small files (a README, a licence) next to the pinned executable. */
const STRICT_TAR_SLACK = 1024 * 1024;

/**
 * Safe extraction for a pinned helper shipped as a .tgz (macOS cloudflared, issue #36). The archive is inflated no
 * further than the pinned file and the slack can explain (no gzip bomb); every header's checksum must be right; it may
 * hold only regular files and folders, under relative names without "..", and no PAX/GNU header that renames entries;
 * exactly one entry has the pinned name, and it has the pinned size. Nothing is written from the archive's names: the
 * caller picks where the bytes go. The archive's own SHA-256 is checked before this runs; this is the second fence.
 */
export async function extractTarGzEntryStrict(buf: Buffer, want: StrictEntry): Promise<Buffer> {
  let tar: Buffer;
  try {
    tar = await gunzip(buf, { maxOutputLength: want.bytes + STRICT_TAR_SLACK });
  } catch (e) {
    throw new Error(e instanceof RangeError || (e as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE" ? "archive inflates beyond the pinned size" : "not a gzip archive");
  }
  const field = (o: number, n: number) => {
    const s = tar.subarray(o, o + n);
    const z = s.indexOf(0);
    return s.toString("utf8", 0, z < 0 ? n : z);
  };
  const norm = (name: string) => name.replace(/^(\.\/)+/, "");
  let found: Buffer | null = null;
  let off = 0;
  for (;;) {
    if (off + 512 > tar.length) throw new Error("truncated tar archive");
    const header = tar.subarray(off, off + 512);
    if (header.every((b) => b === 0)) break;
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : header[i];
    const stored = parseInt(field(off + 148, 8).trim() || "-1", 8);
    if (stored !== sum) throw new Error("corrupt tar header");
    const sizeText = field(off + 124, 12).trim();
    if (!/^[0-7]+$/.test(sizeText)) throw new Error("corrupt tar header");
    const size = parseInt(sizeText, 8);
    const type = String.fromCharCode(header[156] || 48);
    const prefix = field(off + 257, 6).startsWith("ustar") ? field(off + 345, 155) : "";
    const name = norm(prefix ? `${prefix}/${field(off, 100)}` : field(off, 100));
    if (type !== "0" && type !== "5") throw new Error(`refused tar entry type ${JSON.stringify(type)}`);
    if (type === "5" && (name === "" || name === ".")) {
      off += 512 + Math.ceil(size / 512) * 512; // the archive's own top folder ("./")
      continue;
    }
    if (!name || name.startsWith("/") || name.includes("\\") || name.split("/").includes("..")) throw new Error("refused tar entry name");
    const dataEnd = off + 512 + size;
    if (dataEnd > tar.length) throw new Error("truncated tar archive");
    if (type === "0" && name === norm(want.entry)) {
      if (found) throw new Error(`${want.entry} appears twice in archive`);
      if (size !== want.bytes) throw new Error(`${want.entry} has ${size} bytes, pinned ${want.bytes}`);
      found = Buffer.from(tar.subarray(off + 512, dataEnd));
    }
    off += 512 + Math.ceil(size / 512) * 512;
  }
  if (!found) throw new Error(`${want.entry} not found in archive`);
  return found;
}
