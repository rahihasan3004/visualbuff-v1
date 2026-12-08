import { createHash } from "node:crypto";

export type SharePct = { fonts: number; resources: number };
type Pack = { slug: string; tags: string[]; meta: Record<string, unknown> };

const rank = (slug: string) => createHash("md5").update(slug).digest("hex");

// Which packs a limited plan gets. Each pack has a fixed place in line within its video type, so raising the
// percentage only adds packs and lowering it only removes the last ones. Packs with the old meta.starter mark stay
// first in line, so customers keep what they have today. Sound packs are open to all and never counted.
export function starterShare(packs: Pack[], pct: SharePct) {
  const groups = new Map<string, Pack[]>();
  for (const p of packs) {
    if (p.meta.category === "sfx") continue;
    const key = `${p.meta.category === "fonts" ? "fonts" : "resources"}:${p.tags[0] ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const share = new Set<string>();
  for (const [key, group] of groups) {
    const percent = key.startsWith("fonts:") ? pct.fonts : pct.resources;
    const take = percent > 0 ? Math.max(1, Math.round((group.length * percent) / 100)) : 0;
    const line = group.toSorted((a, b) => Number(b.meta.starter === true) - Number(a.meta.starter === true) || rank(a.slug).localeCompare(rank(b.slug)));
    for (const p of line.slice(0, take)) share.add(p.slug);
  }
  return share;
}
