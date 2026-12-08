import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getAccess } from "@/lib/access";
import { listEffects } from "@/lib/effects";
import { filesOf, findPath, previewUrls, listItems, SHELVES } from "@/lib/library";
import { PickForm } from "@/components/pick-list";
import { startCheckout } from "../../dashboard/billing-actions";

export const metadata: Metadata = { title: "Choose your styles and effects" };

// Read lazily and fail closed: the preview pictures are decoration, so if public/effects wasn't traced
// into this route's bundle (Vercel), the page still renders with effects shown without a thumbnail.
let thumbs: Set<string> | null = null;
function effectThumbs() {
  if (thumbs) return thumbs;
  try {
    thumbs = new Set(readdirSync(join(process.cwd(), "public/effects")).map((f) => f.replace(/\.webp$/, "")));
  } catch {
    thumbs = new Set();
  }
  return thumbs;
}

// Checkout for a plan with pick limits (Starter): choose the styles and effects first, then go to Whop.
export default async function PickPage({ params, searchParams }: { params: Promise<{ planId: string }>; searchParams: Promise<{ pick?: string }> }) {
  const [{ planId }, { pick }] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/pricing/${planId}`);
  const [plan] = await db.select().from(plans).where(and(eq(plans.id, planId), eq(plans.active, true)));
  if (!plan || (plan.styleLimit == null && plan.effectLimit == null)) redirect("/pricing");
  if ((await getAccess(user)).source === "subscription") redirect("/dashboard");

  const [styles, effects] = await Promise.all([listItems("style", { published: true }), listEffects({ published: true })]);
  const files = await filesOf(styles.map((s) => s.id));
  const covers = styles.map((s) => findPath(files.filter((x) => x.itemId === s.id), SHELVES.style.cover));
  const direct = await previewUrls(covers.flatMap((f) => (f ? [f.id] : [])));
  const cover = (id: string) => {
    const f = covers[styles.findIndex((s) => s.id === id)];
    return f ? direct(f.id) : undefined;
  };
  const lists = [
    ...(plan.styleLimit != null ? [{ name: "styles", limit: plan.styleLimit, options: styles.map((s) => ({ slug: s.slug, name: s.name, image: cover(s.id) })) }] : []),
    ...(plan.effectLimit != null
      ? [{ name: "effects", limit: plan.effectLimit, options: effects.map((e) => ({ slug: e.slug, name: e.name, image: effectThumbs().has(e.slug) ? `/effects/${e.slug}.webp` : undefined })) }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <Link href="/pricing" className="text-sm text-muted hover:text-paper">← All plans</Link>
      <h1 className="headline mt-6">Build your {plan.name} plan.</h1>
      <p className="mt-4 text-sm text-muted">These are the looks and effects your AI can use. Want every one? <Link href="/pricing" className="underline">See the other plans</Link>.</p>
      {pick && <p className="mt-6 text-sm text-warn">Pick the full number of {pick === "effects" ? "effects" : "styles"} before subscribing.</p>}
      <PickForm action={startCheckout} planId={plan.id} planName={plan.name} lists={lists} />
    </div>
  );
}
