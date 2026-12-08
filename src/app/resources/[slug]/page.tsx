import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccess, packFilter, unlocked } from "@/lib/access";
import { isAdmin, requireUser } from "@/lib/auth";
import { CopyBlock } from "@/components/copy-block";
import { PackGallery } from "@/components/pack-gallery";
import { filesOf, galleryFileUrl, getItem } from "@/lib/library";

export const metadata: Metadata = { title: "Resource pack", robots: { index: false } };

// Inside one resource pack. Same rule as /api/files, which also guards the ZIP this page opens.
export default async function ResourcePackPage({ params }: PageProps<"/resources/[slug]">) {
  const { slug } = await params;
  const user = await requireUser(`/resources/${slug}`);
  const access = await getAccess(user);
  const item = await getItem("pack", slug);
  if (!item || item.meta.category !== "resources") notFound();
  const allowed = isAdmin(user) || (access.active && (await packFilter(unlocked(user, access)))(item));
  const zip = allowed ? (await filesOf([item.id])).find((f) => f.path === "pack.zip") : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <Link href="/resources" className="text-sm text-muted hover:text-paper">← All resources</Link>
      {!zip ? (
        <div className="panel mt-8 sm:p-10">
          <p className="text-xl font-medium tracking-tight">{access.active ? "This pack isn't in your plan." : "No plan yet."}</p>
          <p className="mt-2 text-sm text-muted">{access.active ? "Upgrade to open every resource pack." : "Pick a plan to open the resource library."}</p>
          <Link href="/pricing" className="btn-primary mt-6">See plans</Link>
        </div>
      ) : (
        <>
          <h1 className="headline mt-6">{item.name}</h1>
          <p className="mt-4 text-sm text-muted">{String(item.meta.items ?? "")} items · {String(item.meta.license ?? "")}</p>
          <div className="mt-6 max-w-md"><CopyBlock wrap code={`Use the ${item.name} pack`} /></div>
          <a href={galleryFileUrl(zip.id)} download={`${item.slug}.zip`} className="mt-3 inline-block text-sm text-muted underline hover:text-paper">Download</a>
          <PackGallery zipUrl={galleryFileUrl(zip.id)} />
        </>
      )}
    </div>
  );
}
