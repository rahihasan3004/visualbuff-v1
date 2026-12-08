import type { Metadata } from "next";
import { ResourceTabs } from "@/components/resource-tabs";
import Link from "next/link";
import { getAccess, librarySummary, packFilter, unlocked } from "@/lib/access";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { LockedPreview } from "@/components/locked-preview";
import { BigCount } from "@/components/big-count";
import { CopyBlock } from "@/components/copy-block";
import { parseType, TypeFilter } from "@/components/type-filter";
import { filesOf, galleryFileUrl, listItems, previewUrls } from "@/lib/library";

export const metadata: Metadata = { title: "Resources", description: "Motion graphics resource packs for AI video projects, available through the MotionSmith MCP." };

export default async function ResourcesPage({ searchParams }: PageProps<"/resources">) {
  const user = await getCurrentUser();
  const [access, summary] = await Promise.all([user ? getAccess(user) : null, librarySummary()]);
  const active = Boolean(access?.active) || (user ? isAdmin(user) : false);
  const current = parseType((await searchParams).type);

  const allAll = (await listItems("pack", { published: true })).filter((p) => p.meta.category === "resources");
  // Same rule as MCP get_assets and /api/files: limited plans see only their share.
  // Without a plan: the first few as a teaser, with no copy prompts or downloads.
  const all = active ? allAll : allAll.slice(0, 6);
  const mine = user && access?.active ? all.filter(await packFilter(unlocked(user, access))) : all;
  const rows = current ? mine.filter((p) => p.tags.includes(current)) : mine;
  const files = await filesOf(rows.map((r) => r.id));
  const fileOf = (id: string, path: string) => files.find((f) => f.itemId === id && f.path === path);
  const locked = all.length - mine.length;
  const previewUrl = await previewUrls(rows.flatMap((r) => fileOf(r.id, "preview.webp")?.id ?? []));

  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <ResourceTabs current="packs" />
      <h1 className="headline">{active ? "Your resources" : "Resources"}</h1>
      <BigCount value={summary.resources} label="resource packs for any video" />

      {!active ? (
        <LockedPreview total={summary.resources} what="resource packs" signedIn={Boolean(user)}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((p) => {
              const preview = fileOf(p.id, "preview.webp");
              return (
                <article key={p.id} className="panel">
                  {preview && <img src={previewUrl(preview.id)} alt="" className="-mx-6 -mt-6 mb-5 aspect-video w-[calc(100%+3rem)] max-w-none object-cover" />}
                  <h2 className="panel-title">{p.name}</h2>
                  <p className="mt-2 line-clamp-2 text-sm text-muted">{p.description}</p>
                </article>
              );
            })}
          </div>
        </LockedPreview>
      ) : (
        <>
          <TypeFilter path="/resources" current={current} />
          {locked > 0 && (
            <p className="mt-6 text-sm text-muted">
              You have {mine.length} of {all.length} packs. <Link href="/pricing" className="underline hover:text-paper">Upgrade to Pro</Link> for all of them, and every new one we add.
            </p>
          )}
          {rows.length === 0 ? (
            <p className="mt-12 text-muted">No resources here yet. Check back soon.</p>
          ) : (
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((p) => {
                const preview = fileOf(p.id, "preview.webp");
                const zip = fileOf(p.id, "pack.zip");
                return (
                  <article key={p.id} className="group relative flex flex-col rounded-2xl border border-white/10 bg-ink-2/60 p-3 transition-colors hover:border-white/25">
                    {preview && <div className="overflow-hidden rounded-xl bg-black"><img src={previewUrl(preview.id)} alt={`Preview of ${p.name}`} loading="lazy" className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" /></div>}
                    <div className="flex flex-1 flex-col px-3 pb-3 pt-5">
                    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-faint">{String(p.meta.group ?? "Resources")}</p>
                    <h2 className="mt-2 text-lg font-semibold tracking-[-0.02em]"><Link href={`/resources/${p.slug}`} className="after:absolute after:inset-0">{p.name}</Link></h2>
                    <p className="mt-2 line-clamp-2 flex-1 text-sm leading-relaxed text-muted">{p.description}</p>
                    <p className="mt-4 flex items-end gap-2">
                      <span className="silver-num text-4xl font-medium leading-none tracking-[-0.05em]">{String(p.meta.items ?? "")}</span>
                      <span className="text-xs text-muted">items</span>
                      <span className="ml-auto text-xs text-faint">{String(p.meta.license ?? "")}</span>
                    </p>
                    <p className="mb-1.5 mt-5 text-xs text-faint">Tell your AI</p>
                    <div className="relative z-10"><CopyBlock wrap code={`Use the ${p.name} pack`} /></div>
                    {zip && <a href={galleryFileUrl(zip.id)} download={`${p.slug}.zip`} className="relative z-10 mt-3 text-sm text-muted underline hover:text-paper">Download</a>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
