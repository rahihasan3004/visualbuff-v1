import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { getAccess, librarySummary, unlocked } from "@/lib/access";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { LockedPreview } from "@/components/locked-preview";
import { BigCount } from "@/components/big-count";
import { CopyBlock } from "@/components/copy-block";
import { EffectFilter } from "@/components/effect-filter";
import { Magnifier } from "@/components/magnifier";
import { EFFECT_LABELS, listEffects, type EffectCategory } from "@/lib/effects";

export const metadata: Metadata = { title: "Effects", description: "Motion design effects your AI can apply to videos through the MotionSmith MCP." };


export default async function EffectsPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const { cat } = await searchParams;
  const user = await getCurrentUser();
  // Preview pictures live in public/effects/<slug>.webp (read per request so new files show without a restart).
  const thumbs = new Set(readdirSync(join(process.cwd(), "public/effects")).map((f) => f.replace(/\.webp$/, "")));
  const [access, summary] = await Promise.all([user ? getAccess(user) : null, librarySummary()]);
  const admin = user ? isAdmin(user) : false;
  const active = Boolean(access?.active) || admin;
  // Same rule as the MCP list_effects tool: Starter sees only its picks, other plans see everything.
  const open = user && access?.active ? unlocked(user, access).effects : null;
  // Without a plan: a few cards as a teaser (names and pictures only; recipes never reach the page).
  const all = active ? (await listEffects({ published: !admin })).filter((e) => !open || open.has(e.slug)) : (await listEffects({ published: true })).slice(0, 6);
  const cats = active ? [...new Set(all.map((e) => e.category))] : [];
  const rows = all; // filtered in the browser by EffectFilter
  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <h1 className="headline">{active ? "Your effects" : "Effects"}</h1>
      {/* Admins count drafts too, so the number matches the list they see. */}
      <BigCount value={admin ? all.length : summary.effects} label="effects your AI can build" />
      {admin && all.some((e) => !e.published) && (
        <p className="mt-3 text-sm text-faint">Admin view: includes {all.filter((e) => !e.published).length} drafts customers can&apos;t see yet.</p>
      )}
      {cats.length > 1 && (
        <EffectFilter
          initial={cat}
          tabs={[{ id: "", label: "All", count: all.length }, ...cats.sort((a, b) => (a === "text" ? -1 : b === "text" ? 1 : 0)).map((c) => ({
            id: c,
            label: c === "text" ? "Premium text effects" : c === "subject" ? "Subject cut-out" : c === "data" ? "Numbers & data" : (EFFECT_LABELS[c as EffectCategory] ?? c),
            count: all.filter((e) => e.category === c).length,
          }))]}
        />
      )}

      {!active ? (
        <LockedPreview total={summary.effects} what="effects" signedIn={Boolean(user)}>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((e) => (
              <article key={e.id} className="panel">
                {thumbs.has(e.slug) && <img src={`/effects/${e.slug}.webp`} alt="" className="-mx-6 -mt-6 mb-5 aspect-video w-[calc(100%+3rem)] max-w-none object-cover" />}
                <h2 className="panel-title">{e.name}</h2>
                <p className="mt-2 text-sm text-muted">{e.summary}</p>
              </article>
            ))}
          </div>
        </LockedPreview>
      ) : rows.length === 0 ? (
        <p className="mt-12 text-muted">No effects here yet. Check back soon.</p>
      ) : (
        <div className="mt-12 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {/* Never render e.recipe: it's the paid content only the AI gets through MCP get_effect. */}
          {rows.map((e) => (
            <article key={e.id} data-cat={e.category} tabIndex={0} className="group panel relative flex flex-col outline-none transition-colors hover:z-10 hover:bg-ink-3 focus-within:z-10">
              {thumbs.has(e.slug) && (
                <Magnifier src={`/effects/${e.slug}.webp`} alt={`Preview of ${e.name}`} className="-mx-6 -mt-6 mb-5 aspect-video w-[calc(100%+3rem)] max-w-none" />
              )}
              <p className="text-xs text-faint">{EFFECT_LABELS[e.category as EffectCategory] ?? e.category}</p>
              <h2 className="panel-title mt-3">{e.name}{!e.published && <span className="ml-2 text-xs text-faint">(draft)</span>}</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{e.summary}</p>
              {thumbs.has(`${e.slug}-frames`) && (
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-muted">Animation frames</summary>
                  <img src={`/effects/${e.slug}-frames.webp`} alt={`${e.name} animation, frame by frame`} loading="lazy" className="mt-3 w-full rounded" />
                </details>
              )}
              <p className="mb-1.5 mt-5 text-xs text-faint">Tell your AI</p>
              <CopyBlock wrap code={`Use the ${e.slug} effect`} />
              {e.tags.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {e.tags.map((t) => (
                    <span key={t} className="pill border-line text-muted">{t}</span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="mt-16 text-xs leading-relaxed text-faint">
        Preview pictures and animation frames are taken from videos by other creators as inspiration only. They are not original videos
        by MotionSmith and are not offered as such; your AI rebuilds each effect from its written recipe.
      </p>
    </div>
  );
}
