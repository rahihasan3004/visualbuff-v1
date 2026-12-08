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

export const metadata: Metadata = { title: "Fonts", description: "Open-licence fonts for motion graphics, ready for your AI to use through the MotionSmith MCP." };

export default async function FontsPage({ searchParams }: PageProps<"/fonts">) {
  const user = await getCurrentUser();
  const [access, summary] = await Promise.all([user ? getAccess(user) : null, librarySummary()]);
  const active = Boolean(access?.active) || (user ? isAdmin(user) : false);
  const current = parseType((await searchParams).type);

  const fontsAll = (await listItems("pack", { published: true })).filter((p) => p.meta.category === "fonts");
  // Same rule as MCP get_assets and /api/files: limited plans see only their share.
  // Without a plan: the first few as a teaser, with no copy prompts or downloads.
  const fonts = active ? fontsAll : fontsAll.slice(0, 6);
  const mine = user && access?.active ? fonts.filter(await packFilter(unlocked(user, access))) : fonts;
  const rows = current ? mine.filter((f) => f.tags.includes(current)) : mine;
  const files = await filesOf(rows.map((r) => r.id));
  const fileOf = (id: string, path: string) => files.find((f) => f.itemId === id && f.path === path);
  const locked = fonts.length - mine.length;
  const previewOf = (id: string) => fileOf(id, "preview.woff2") ?? fileOf(id, "preview.ttf");
  const previewUrl = await previewUrls(rows.flatMap((r) => previewOf(r.id)?.id ?? []));

  const faces = rows
    .map((r) => {
      // Fonts with a reserved name keep their original file as the preview.
      const preview = previewOf(r.id);
      const woff2 = preview?.path === "preview.woff2";
      return preview ? `@font-face{font-family:"${r.slug}";src:url(${previewUrl(preview.id)}) format("${woff2 ? "woff2" : "truetype"}");font-display:swap}` : "";
    })
    .join("");

  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <ResourceTabs current="fonts" />
      <h1 className="headline">{active ? "Your fonts" : "Fonts"}</h1>
      <BigCount value={summary.fonts} label="fonts, free for commercial videos" />

      {!active ? (
        <LockedPreview total={summary.fonts} what="fonts" signedIn={Boolean(user)}>
          <style dangerouslySetInnerHTML={{ __html: faces }} />
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((f) => (
              <article key={f.id} className="panel">
                <p className="text-xs text-faint">{String(f.meta.classification ?? "Font")}</p>
                <h2 className="mt-3 truncate text-3xl leading-tight" style={{ fontFamily: `"${f.slug}", sans-serif` }}>{String(f.meta.family ?? f.name)}</h2>
                <p className="mt-2 truncate text-lg text-muted" style={{ fontFamily: `"${f.slug}", sans-serif` }}>Make every frame move 0123</p>
              </article>
            ))}
          </div>
        </LockedPreview>
      ) : (
        <>
          <style dangerouslySetInnerHTML={{ __html: faces }} />
          <TypeFilter path="/fonts" current={current} />

          {locked > 0 && (
            <p className="mt-6 text-sm text-muted">
              You have {mine.length} of {fonts.length} fonts. <Link href="/pricing" className="underline hover:text-paper">Upgrade to Pro</Link> for all of them, and every new one we add.
            </p>
          )}

          {rows.length === 0 ? (
            <p className="mt-12 text-muted">No fonts here yet. Check back soon.</p>
          ) : (
            <div className="mt-8 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((f) => {
                const zip = fileOf(f.id, "pack.zip");
                const family = String(f.meta.family ?? f.name);
                const weights = Array.isArray(f.meta.weights) ? (f.meta.weights as number[]) : [];
                return (
                  <article key={f.id} className="panel flex flex-col">
                    <p className="text-xs text-faint">{String(f.meta.classification ?? "Font")}</p>
                    <h2 className="mt-3 truncate text-3xl leading-tight" style={{ fontFamily: `"${f.slug}", sans-serif` }}>{family}</h2>
                    <p className="mt-2 truncate text-lg text-muted" style={{ fontFamily: `"${f.slug}", sans-serif` }}>Make every frame move 0123</p>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{f.description}</p>
                    <p className="mt-3 text-xs text-faint">
                      {weights.length > 0 && `${f.meta.variable ? `Weights ${weights.join("–")}` : `${weights.length} weight${weights.length === 1 ? "" : "s"}`} · `}
                      {String(f.meta.designer ?? "")}
                    </p>
                    <p className="mb-1.5 mt-5 text-xs text-faint">Tell your AI</p>
                    <CopyBlock wrap code={`Use the ${family} font`} />
                    {zip && <a href={galleryFileUrl(zip.id)} download={`${f.slug}.zip`} className="mt-3 text-sm text-muted underline hover:text-paper">Download</a>}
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
