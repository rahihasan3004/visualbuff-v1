// Proves the Starter limits and the bulk ZIP scan. Run: npx tsx scripts/check-packs.ts <any .ttf file>
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { compress } from "wawoff2";
import { buildPack, scanZip } from "../src/lib/pack-scan";
import { starterShare } from "../src/lib/starter-share";

async function main() {
  // Starter share
  const types = ["saas", "explainer", "vox", "talking-head"];
  const packs = [...Array(100).keys()].map((i) => ({ slug: `font-${i}`, tags: [types[i % 4]], meta: { category: "fonts", starter: i < 4 } }));
  const sfx = { slug: "sounds", tags: [], meta: { category: "sfx" } };
  const at = (fonts: number) => starterShare([...packs, sfx], { fonts, resources: 0 });
  assert.equal(at(20).size, 20);
  for (const t of types) assert.equal([...at(20)].filter((s) => packs.find((p) => p.slug === s)!.tags[0] === t).length, 5, "even across types");
  assert.ok(!at(20).has("sounds"));
  for (let i = 0; i < 4; i++) assert.ok(at(5).has(`font-${i}`), "marked packs stay first");
  for (let p = 1; p < 100; p++) for (const s of at(p)) assert.ok(at(p + 1).has(s), "raising only adds");
  assert.equal(at(0).size, 0);
  assert.equal(at(100).size, 100);

  // Bulk scan with a real font
  const ttf = readFileSync(process.argv[2]);
  const ofl = "Copyright 2020 Test\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.\nSIL OPEN FONT LICENSE Version 1.1";
  const zip = new JSZip();
  zip.file("bundle/vox/Good/Good-Regular.ttf", ttf);
  zip.file("bundle/vox/Good/OFL.txt", ofl);
  zip.file("bundle/vox/maps/a.txt", "item");
  zip.file("bundle/vox/maps/sub/b.txt", "item");
  const loaded = await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" }));
  const good = await scanZip(loaded);
  const font = good.packs.find((p) => p.category === "fonts")!;
  assert.equal(font.videoType, "vox");
  assert.equal(font.meta.license, "OFL");
  const res = good.packs.find((p) => p.category === "resources")!;
  assert.equal(res.slug, "res-maps");
  assert.equal(res.meta.items, 2);
  assert.deepEqual(Object.keys((await JSZip.loadAsync(await buildPack(loaded, res))).files).filter((f) => !f.endsWith("/")).sort(), ["a.txt", "sub/b.txt"]);
  assert.equal(Object.keys((await JSZip.loadAsync(await buildPack(loaded, font))).files).length, 2);
  assert.ok((await compress(ttf)).length > 0, "woff2 preview");

  const noLicence = new JSZip();
  noLicence.file("Bad/Bad.ttf", ttf);
  const bad = await scanZip(await JSZip.loadAsync(await noLicence.generateAsync({ type: "uint8array" })));
  assert.equal(bad.packs.length, 0);
  assert.match(bad.rejected[0].reason, /No licence/);

  const reserved = new JSZip();
  reserved.file("R/R.ttf", ttf);
  reserved.file("R/OFL.txt", ofl.replace("Test", 'Test, with Reserved Font Name "R"'));
  assert.equal((await scanZip(await JSZip.loadAsync(await reserved.generateAsync({ type: "uint8array" })))).packs[0].meta.reservedName, true);
  console.log(`All checks passed. Font read as: ${font.name}, weights ${font.meta.weights}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
