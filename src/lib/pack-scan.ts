import JSZip from "jszip";
import { VIDEO_TYPES } from "./video-types";

// Maps one big ZIP into packs. Runs in the admin's browser, so the ZIP never passes through Vercel.
// Optional manifest.json at the top: { "<family or folder>": { "videoType": "vox", "name": "...", "description": "..." } }

// Shown in Admin → Packs for the owner to paste to any AI.
export const BULK_ZIP_GUIDE = `Make one ZIP for MotionSmith's bulk import (Admin > Packs). Only include files that may legally be redistributed.

Layout (the top folder is optional):
bundle/
  manifest.json            optional
  vox/                     a video-type folder: saas, explainer, vox or talking-head
    Inter/                 FONTS: a folder per family
      Inter-Regular.ttf    .ttf or .otf only
      Inter-Bold.ttf
      OFL.txt              required
    vintage-maps/          RESOURCES: a folder per pack; subfolders are fine
      map-01.png
      LICENSE.txt          first line is shown on the card, e.g. CC0 (Library of Congress)

Fonts:
- Every family needs a licence file beside it or in a parent folder, named OFL*, LICENSE*, LICENCE* or COPYING*. It must contain the full SIL Open Font License or Apache License text. Anything else is rejected, so never include commercial or personal-use fonts.
- One pack is made per family, using the family name inside the font file, not the file name. Include every weight. Don't rename, convert or edit the font files.
- Don't remove the Reserved Font Name line from an OFL file.

Resources:
- One pack is made per first folder under the video-type folder. Loose files with no folder are rejected.
- The first 4 PNG, JPG or WebP images become the pack's thumbnail, so name the best ones first.
- Use a clear folder name: vintage-maps becomes "Vintage Maps".
- Without a licence file, the pack gets a warning.

manifest.json (optional) sets anything the folders don't. Keys are the font family or the resource folder name:
{
  "Inter": { "videoType": "saas", "description": "Clean UI sans for product videos." },
  "vintage-maps": { "videoType": "vox", "name": "Vintage maps", "description": "Old maps for history explainers." }
}
videoType must be saas, explainer, vox or talking-head. Keep descriptions to one short sentence.

Packs with the same font family or folder name replace the existing pack. Don't include any other files: no .DS_Store, no nested ZIPs. Fonts and resources can be in the same ZIP.`;

export type ScannedPack = {
  slug: string;
  name: string;
  description: string;
  category: "fonts" | "resources";
  videoType: string;
  paths: string[]; // inside the uploaded ZIP
  meta: Record<string, unknown>;
  previewFont: string | null;
  images: string[];
  warning: string | null;
};
export type ScanResult = { packs: ScannedPack[]; rejected: { name: string; reason: string }[] };

const FONT = /\.(ttf|otf)$/i;
const IMAGE = /\.(png|jpe?g|webp)$/i;
const LICENCE = /(^|\/)(ofl|licen[cs]e|copying)[^/]*(\.txt|\.md)?$/i;
const JUNK = /(^|\/)(__MACOSX\/|\.[^/]*$|Thumbs\.db$|desktop\.ini$)/i;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 55);
const typeOf = (segment: string) => VIDEO_TYPES.find((t) => slugify(segment).replace(/-/g, "").includes(t.replace(/-/g, "")));

// Reads family, weight and designer straight from the font's own tables.
export function fontInfo(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = new Map<string, number>();
  for (let i = 0; i < v.getUint16(4); i++) {
    const at = 12 + i * 16;
    tables.set(String.fromCharCode(...bytes.subarray(at, at + 4)), v.getUint32(at + 8));
  }
  const names = new Map<number, string>();
  const nameAt = tables.get("name");
  if (nameAt === undefined) throw new Error("no name table");
  const start = nameAt + v.getUint16(nameAt + 4);
  for (let i = 0; i < v.getUint16(nameAt + 2); i++) {
    const r = nameAt + 6 + i * 12;
    const [platform, lang, id, len, off] = [v.getUint16(r), v.getUint16(r + 4), v.getUint16(r + 6), v.getUint16(r + 8), v.getUint16(r + 10)];
    const raw = bytes.subarray(start + off, start + off + len);
    if (platform === 3 && lang === 0x409) names.set(id, new TextDecoder("utf-16be").decode(raw));
    else if (platform === 1 && !names.has(id)) names.set(id, new TextDecoder("latin1").decode(raw));
  }
  const family = names.get(16) ?? names.get(1);
  if (!family) throw new Error("no family name");
  const os2 = tables.get("OS/2");
  const fvar = tables.get("fvar");
  let weights = [os2 === undefined ? 400 : v.getUint16(os2 + 4)];
  if (fvar !== undefined) {
    const size = v.getUint16(fvar + 10);
    for (let i = 0; i < v.getUint16(fvar + 8); i++) {
      const a = fvar + v.getUint16(fvar + 4) + i * size;
      if (String.fromCharCode(...bytes.subarray(a, a + 4)) === "wght") weights = [v.getInt32(a + 4) >> 16, v.getInt32(a + 12) >> 16];
    }
  }
  return { family: family.trim(), weights, variable: fvar !== undefined, designer: names.get(9) ?? "" };
}

export function licenceOf(text: string) {
  const license = /SIL OPEN FONT LICEN[CS]E/i.test(text) ? "OFL" : /Apache License/i.test(text) ? "Apache-2.0" : null;
  return { license, reservedName: /with Reserved Font Names?\b/i.test(text) };
}

export async function scanZip(zip: JSZip): Promise<ScanResult> {
  const all = Object.values(zip.files).filter((f) => !f.dir && !JUNK.test(f.name) && !f.name.split("/").includes("..")).map((f) => f.name);
  const manifestPath = all.find((p) => p.split("/").pop() === "manifest.json" && p.split("/").length <= 2);
  let manifest: Record<string, { videoType?: string; name?: string; description?: string }> = {};
  if (manifestPath) {
    try {
      manifest = JSON.parse(await zip.file(manifestPath)!.async("string"));
    } catch {
      throw new Error("manifest.json isn't valid JSON.");
    }
  }
  const noted = (key: string) => manifest[key] ?? manifest[Object.keys(manifest).find((k) => k.toLowerCase() === key.toLowerCase()) ?? ""];
  const typeFrom = (path: string, key: string) => {
    const wanted = noted(key)?.videoType;
    if (wanted && (VIDEO_TYPES as readonly string[]).includes(wanted)) return wanted;
    return path.split("/").slice(0, -1).map(typeOf).find(Boolean) ?? "";
  };

  const rejected: ScanResult["rejected"] = [];
  const licences = all.filter((p) => LICENCE.test(p));
  const nearestLicence = (path: string) => {
    for (let dir = path; dir.includes("/"); ) {
      dir = dir.slice(0, dir.lastIndexOf("/"));
      const hit = licences.find((l) => l.slice(0, l.lastIndexOf("/")) === dir);
      if (hit) return hit;
    }
    return licences.find((l) => !l.includes("/")) ?? null;
  };

  // Fonts: one pack per family.
  const families = new Map<string, { path: string; weights: number[]; variable: boolean; designer: string; licence: string | null }[]>();
  for (const path of all.filter((p) => FONT.test(p))) {
    try {
      const info = fontInfo(await zip.file(path)!.async("uint8array"));
      families.set(info.family, [...(families.get(info.family) ?? []), { ...info, path, licence: nearestLicence(path) }]);
    } catch (e) {
      rejected.push({ name: path, reason: `Not a readable font (${e instanceof Error ? e.message : e}).` });
    }
  }
  const packs: ScannedPack[] = [];
  for (const [family, faces] of families) {
    const licencePath = faces.find((f) => f.licence)?.licence ?? null;
    const { license, reservedName } = licencePath ? licenceOf(await zip.file(licencePath)!.async("string")) : { license: null, reservedName: false };
    if (!license) {
      rejected.push({ name: family, reason: licencePath ? "Its licence isn't OFL or Apache, so it can't be redistributed." : "No licence file found, so it can't be redistributed." });
      continue;
    }
    const regular = faces.find((f) => f.variable) ?? faces.toSorted((a, b) => Math.abs(a.weights[0] - 400) - Math.abs(b.weights[0] - 400))[0];
    const weights = [...new Set(faces.flatMap((f) => f.weights))].sort((a, b) => a - b);
    const variable = faces.some((f) => f.variable);
    const note = noted(family);
    packs.push({
      slug: `font-${slugify(family)}`,
      name: note?.name ?? family,
      description: note?.description ?? `${family} font, ${variable ? "variable" : `${weights.length} weight${weights.length === 1 ? "" : "s"}`}. ${license} licence.`,
      category: "fonts",
      videoType: typeFrom(faces[0].path, family),
      paths: [...faces.map((f) => f.path), licencePath!],
      meta: { family, weights, variable, designer: faces[0].designer, license, reservedName },
      previewFont: regular.path,
      images: [],
      warning: reservedName ? "Reserved font name: the preview uses the untouched file." : null,
    });
  }

  // Resources: one pack per top folder, skipping wrapper and video-type folders.
  const fontFolders = new Set(all.filter((p) => FONT.test(p)).map((p) => p.slice(0, p.lastIndexOf("/"))));
  const rest = all.filter((p) => !FONT.test(p) && p !== manifestPath && !(LICENCE.test(p) && fontFolders.has(p.slice(0, p.lastIndexOf("/")))));
  const tops = new Set(rest.map((p) => p.split("/")[0]));
  const wrapper = tops.size === 1 && rest.every((p) => p.includes("/")) ? 1 : 0;
  const groups = new Map<string, string[]>();
  for (const path of rest) {
    const folders = path.split("/").slice(wrapper, -1).filter((s) => !typeOf(s));
    if (!folders[0]) {
      rejected.push({ name: path, reason: "A loose file with no folder; put it in a folder named after its pack." });
      continue;
    }
    groups.set(folders[0], [...(groups.get(folders[0]) ?? []), path]);
  }
  for (const [folder, paths] of groups) {
    const items = paths.filter((p) => !LICENCE.test(p));
    if (!items.length) continue;
    const note = noted(folder);
    const name = note?.name ?? folder.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const licencePath = paths.find((p) => LICENCE.test(p));
    const licence = licencePath ? (await zip.file(licencePath)!.async("string")).trim().split(/\r?\n/)[0].slice(0, 60) : "";
    packs.push({
      slug: `res-${slugify(folder)}`,
      name,
      description: note?.description ?? `${name}: ${items.length} items.`,
      category: "resources",
      videoType: typeFrom(paths[0], folder),
      paths,
      meta: { items: items.length, group: name, license: licence },
      previewFont: null,
      images: items.filter((p) => IMAGE.test(p)).slice(0, 4),
      warning: licencePath ? null : "No licence file: check you may redistribute these.",
    });
  }
  return { packs, rejected };
}

// The customer's pack: flat for fonts, folders kept for resources.
export async function buildPack(zip: JSZip, pack: ScannedPack) {
  const out = new JSZip();
  const prefix = pack.category === "resources" ? pack.paths.reduce((a, p) => { while (a && !p.startsWith(a)) a = a.slice(0, a.slice(0, -1).lastIndexOf("/") + 1); return a; }, pack.paths[0].slice(0, pack.paths[0].lastIndexOf("/") + 1)) : null;
  for (const path of pack.paths) out.file(prefix === null ? path.split("/").pop()! : path.slice(prefix.length), await zip.file(path)!.async("uint8array"));
  return out.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
