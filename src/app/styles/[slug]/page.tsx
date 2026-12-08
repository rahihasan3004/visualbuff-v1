import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccess, unlocked } from "@/lib/access";
import { isAdmin, requireUser } from "@/lib/auth";
import { TastePicker, type TasteFrame } from "@/components/taste-picker";
import { fileBytes, filesOf, getItem, previewUrls } from "@/lib/library";
import { getBrand } from "@/lib/settings";

export const metadata: Metadata = { title: "Style", robots: { index: false } };

const LABELS: Record<string, string> = {
  "3d-camera": "3D & camera moves", ui: "UI & app screens", type: "Type & titles", data: "Numbers & charts",
  transition: "Transitions", "logo-end": "Logo & endings", "map-archive": "Maps & archive", other: "Other",
};

// Inside one style: only what a person needs to direct their AI (the taste frames). The AI gets the rest via MCP.
// Same access rule as /api/files, which also guards each frame.
export default async function StylePage({ params }: PageProps<"/styles/[slug]">) {
  const { slug } = await params;
  const user = await requireUser(`/styles/${slug}`);
  const [item, access, brand] = await Promise.all([getItem("style", slug), getAccess(user), getBrand()]);
  if (!item) notFound();
  const open = unlocked(user, access);
  const allowed = isAdmin(user) || (access.active && (open.styles?.has(item.slug) ?? true));

  let groups: { label: string; frames: TasteFrame[] }[] = [];
  if (allowed) {
    const files = await filesOf([item.id]);
    const csv = files.find((f) => f.path === "taste/index.csv");
    const rows = csv ? (await fileBytes(csv.id))?.toString("utf8").split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(",")) ?? [] : [];
    const byPath = new Map(files.map((f) => [f.path, f.id]));
    const url = await previewUrls(rows.map(([id]) => byPath.get(`taste/${id}.webp`)).filter((x): x is string => Boolean(x)));
    const frames = rows.flatMap(([id, category]) => {
      const fid = byPath.get(`taste/${id}.webp`);
      return fid ? [{ id, category, src: url(fid) }] : [];
    });
    groups = Object.keys(LABELS).map((c) => ({ label: LABELS[c], frames: frames.filter((f) => (LABELS[f.category] ? f.category : "other") === c) })).filter((g) => g.frames.length);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <Link href="/styles" className="btn-ghost !py-2 text-sm">← All styles</Link>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div>
          <h1 className="headline">{item.name}</h1>
          <p className="mt-4 line-clamp-2 max-w-xl text-muted">{item.description}</p>
        </div>
        {allowed && groups.length > 0 && (
          <video src="/videos/style-picker-tutorial.mp4" poster="/videos/style-picker-tutorial.webp" controls playsInline preload="none"
            className="aspect-video w-full rounded-xl border border-line bg-ink-2 shadow-[0_20px_60px_-20px_rgba(255,102,25,0.25)]" />
        )}
      </div>
      {!allowed ? (
        <div className="panel mt-8 sm:p-10">
          <p className="text-xl font-medium tracking-tight">{access.active ? "This style isn't in your plan." : "No plan yet."}</p>
          <p className="mt-2 text-sm text-muted">{access.active ? "Upgrade to open every style." : "Pick a plan to open the styles."}</p>
          <Link href="/pricing" className="btn-primary mt-6">See plans</Link>
        </div>
      ) : groups.length === 0 ? (
        <div className="panel mt-8 text-muted">The taste frames for this style are on their way. You can already use it: tell your AI to use the &ldquo;{item.slug}&rdquo; style.</div>
      ) : (
        <>
          <TastePicker slug={item.slug} brand={brand.name} groups={groups} />
          <p className="mt-16 text-xs text-faint">
            Frames are direction only. Your AI never copies their text, people or logos.
          </p>
        </>
      )}
    </div>
  );
}
