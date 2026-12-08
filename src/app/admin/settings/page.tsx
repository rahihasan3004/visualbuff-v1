import { requireAdmin } from "@/lib/auth";
import Link from "next/link";
import { and, count, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { engines, libraryItems, plans } from "@/db/schema";
import { baseUrl } from "@/lib/config";
import { getSettings, mask } from "@/lib/settings";
import { directUpload } from "@/lib/storage";
import { notifyChannels } from "@/lib/notify";
import { BrandForm, GoogleForm, WhopForm } from "./forms";
import { NotifyTest } from "./notify-test";

function Step({ done, children, optional }: { done: boolean; children: React.ReactNode; optional?: boolean }) {
  return (
    <li className="flex items-start gap-3 text-sm">
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${done ? "border-ok bg-ok/15 text-ok" : "border-line text-faint"}`}>
        {done ? "✓" : ""}
      </span>
      <span className={done ? "text-muted line-through decoration-line" : ""}>
        {children} {optional && <span className="text-xs text-faint">(optional)</span>}
      </span>
    </li>
  );
}

export default async function AdminSettings(props: PageProps<"/admin/settings">) {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const welcome = (await props.searchParams).welcome === "1";
  const s = await getSettings();
  const shelf = (kind: "style" | "pack") =>
    db.select({ n: count() }).from(libraryItems).where(and(eq(libraryItems.kind, kind), eq(libraryItems.published, true)));
  const [[{ published }], [{ priced }], [styles], [packs]] = await Promise.all([
    db.select({ published: count() }).from(engines).where(eq(engines.published, true)),
    db.select({ priced: count() }).from(plans).where(isNotNull(plans.stripePriceId)),
    shelf("style"),
    shelf("pack"),
  ]);
  const alerts = notifyChannels();
  const whopOn = Boolean(s.whop.apiKey);
  const googleOn = Boolean(s.google.clientId && s.google.clientSecret);

  return (
    <div className="space-y-5">
      <section className={`card ${welcome ? "border-ember/60" : ""}`}>
        <p className="label">{welcome ? "Welcome! Finish setting up" : "Setup checklist"}</p>
        <ul className="mt-3 space-y-2.5">
          <Step done={s.brand.name !== "MotionSmith" || Boolean(s.brand.logo)}>Set your site name, logo and colour (Brand, below)</Step>
          <Step done={whopOn}>Connect Whop so customers can pay (Payments, below)</Step>
          <Step done={whopOn && Boolean(s.whop.webhookSecret)}>Whop webhook active (automatic once the site is on https)</Step>
          <Step done={priced > 0}>
            Link your plans to Whop prices in <Link href="/admin/plans" className="underline">Plans</Link>
          </Step>
          <Step done={published > 0}>
            Publish at least one video engine in <Link href="/admin/engines" className="underline">Engines</Link>
          </Step>
          <Step done={Boolean(directUpload())}>Connect file storage for big uploads: Supabase Storage (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in Vercel) or a Vercel Blob store</Step>
          <Step done={styles.n > 0}>
            Publish styles in <Link href="/admin/styles" className="underline">Styles</Link>
          </Step>
          <Step done={packs.n > 0}>
            Publish sound, font, texture or Lottie packs in <Link href="/admin/packs" className="underline">Packs</Link>
          </Step>
          <Step done={googleOn} optional>Let customers sign in with Google (Google sign-in, below)</Step>
          <Step done={s.brand.companionPackage !== "framewright-companion"} optional>
            Publish the companion to npm under your own name and enter it in Brand
          </Step>
        </ul>
      </section>

      <section className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="display text-3xl">Alerts</h2>
          <span className="flex gap-1.5">
            <span className={`pill ${alerts.telegram ? "border-ok/40 text-ok" : "border-line text-muted"}`}>Telegram {alerts.telegram ? "on" : "off"}</span>
            <span className={`pill ${alerts.email ? "border-ok/40 text-ok" : "border-line text-muted"}`}>Email {alerts.email ? "on" : "off"}</span>
          </span>
        </div>
        <p className="mb-5 text-sm text-muted">New reports and database outages. Keys are in Vercel&apos;s environment variables, so alerts still send while the database is down.</p>
        <NotifyTest />
      </section>

      <section className="card">
        <h2 className="display text-3xl">Brand</h2>
        <p className="mb-5 text-sm text-muted">How the site looks to customers.</p>
        <BrandForm brand={s.brand} />
      </section>

      <section className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="display text-3xl">Payments (Whop)</h2>
          <span className={`pill ${whopOn ? "border-ok/40 text-ok" : "border-line text-muted"}`}>{whopOn ? (s.whop.webhookSecret ? "connected" : "connected · no webhook yet") : "not connected"}</span>
        </div>
        <p className="mb-5 text-sm text-muted">Customers pay on Whop; the webhook turns their plan on here.</p>
        <WhopForm connected={whopOn} maskedKey={mask(s.whop.apiKey)} hasWebhook={Boolean(s.whop.webhookSecret)} webhookUrl={`${baseUrl()}/api/whop/webhook`} />
      </section>

      <section className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="display text-3xl">Google sign-in</h2>
          <span className={`pill ${googleOn ? "border-ok/40 text-ok" : "border-line text-muted"}`}>{googleOn ? "on" : "off"}</span>
        </div>
        <p className="mb-5 text-sm text-muted">Optional. Email and password sign-in always works.</p>
        <GoogleForm configured={googleOn} clientId={s.google.clientId} redirectUri={`${baseUrl()}/api/auth/google/callback`} origin={baseUrl()} />
      </section>
    </div>
  );
}
