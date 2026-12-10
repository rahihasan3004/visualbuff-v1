import type { Metadata } from "next";
import Link from "next/link";
import { and, count, desc, eq, gt, isNull, max } from "drizzle-orm";
import { db } from "@/db";
import { apiKeys, engines, oauthClients, oauthTokens, usageEvents } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getAccess, PROJECT_TOOL, unlocked } from "@/lib/access";
import { SUPPORT_URL } from "@/lib/config";

// Affiliates get their link, clicks and earnings on Whop's Affiliates page (Whop tracks and pays them).
const WHOP_AFFILIATES = "https://whop.com/digital-products-9b3e/affiliates";
import { getSettings } from "@/lib/settings";
import { SETUP_VERSION } from "@/lib/shared-tools";
import { ConnectGuide } from "@/components/connect-guide";
import { openBillingPortal } from "./billing-actions";
import { disconnectApp, revokeApiKey } from "./key-actions";
import { NewKeyForm } from "./new-key-form";
import { VoiceForm } from "./voice-form";
import { clearElevenLabsKey } from "./voice-actions";

export const metadata: Metadata = { title: "Dashboard" };

const fmt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

// What each MCP tool call means, in words a customer understands.
const ACTIVITY: Record<string, string> = {
  start_project: "Started a video",
  get_style: "Used a style",
  list_styles: "Browsed styles",
  get_effect: "Used an effect",
  list_effects: "Browsed effects",
  get_guide: "Read a guide",
  get_scripts: "Downloaded helper scripts",
  get_assets: "Got fonts and textures",
  get_sound_guide: "Got sound effects",
  find_sounds: "Searched sounds",
  get_voice: "Set up voice-over",
  get_setup: "Set up the computer",
  finish_setup: "Finished computer setup",
  account_status: "Checked the account",
  list_engines: "Checked the engines",
};

const BILLING_NOTICES: Record<string, { tone: string; text: string }> = {
  success: { tone: "border-ok/40 text-ok", text: "Payment received. Your subscription will show as active in a few seconds; refresh if needed." },
  unconfigured: { tone: "border-warn/40 text-warn", text: "Payments aren't set up on this site yet." },
  already: { tone: "border-warn/40 text-warn", text: "You already have a subscription. Use Manage billing to change plans." },
  busy: { tone: "border-warn/40 text-warn", text: "Checkout already in progress. Finish it, then try again." },
};

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const q = await props.searchParams;
  const notice = typeof q.billing === "string" ? BILLING_NOTICES[q.billing] : undefined;

  const [access, keys, apps, activity, settings, [{ projects }]] = await Promise.all([
    getAccess(user),
    db.select().from(apiKeys).where(and(eq(apiKeys.userId, user.id), isNull(apiKeys.revokedAt))).orderBy(desc(apiKeys.createdAt)),
    db
      .select({ clientId: oauthClients.clientId, name: oauthClients.name, lastUsed: max(oauthTokens.createdAt) })
      .from(oauthTokens)
      .innerJoin(oauthClients, eq(oauthClients.clientId, oauthTokens.clientId))
      .where(and(eq(oauthTokens.userId, user.id), isNull(oauthTokens.revokedAt), gt(oauthTokens.expiresAt, new Date())))
      .groupBy(oauthClients.clientId, oauthClients.name),
    db
      .select({ tool: usageEvents.tool, detail: usageEvents.detail, at: usageEvents.createdAt, engine: engines.name })
      .from(usageEvents)
      .leftJoin(engines, eq(engines.id, usageEvents.engineId))
      .where(eq(usageEvents.userId, user.id))
      .orderBy(desc(usageEvents.createdAt))
      .limit(6),
    getSettings(),
    db.select({ projects: count() }).from(usageEvents).where(and(eq(usageEvents.userId, user.id), eq(usageEvents.tool, PROJECT_TOOL))),
  ]);
  const billingOn = Boolean(settings.whop.apiKey);

  const open = access.active ? unlocked(user, access) : null;
  const included = (set: Set<string> | null | undefined, what: string) => (set ? `${set.size} ${what} you picked` : `Every ${what.slice(0, -1)}`);
  const setupDone = user.setupVersion >= SETUP_VERSION;

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <h1 className="headline">Hello{user.name ? `, ${user.name.split(" ")[0]}` : ""}.</h1>
      <p className="mt-4 text-sm text-muted">
        {user.email} · member since {fmt(user.createdAt)}
      </p>

      {notice && <p className={`mt-6 border px-4 py-3 text-sm ${notice.tone}`}>{notice.text}</p>}

      <div className="mt-10 grid grid-cols-1 gap-1.5 lg:grid-cols-3">
        <section className={`panel flex flex-col sm:p-8 lg:col-span-2 ${access.active ? "border-white/10 !bg-[#262626]" : ""}`}>
          <p className="label">Your plan</p>
          <p className={`text-[clamp(2rem,4vw,3rem)] font-medium leading-none tracking-[-0.04em] ${access.active ? "" : "text-muted"}`}>
            {access.active ? (access.source === "comp" ? "Complimentary" : (access.plan?.name ?? "Active")) : "No plan yet"}
          </p>
          <p className="mt-3 text-sm text-muted">
            {access.source === "subscription"
              ? `${access.cancelAtPeriodEnd ? "Ends" : "Renews"} ${fmt(access.periodEnd)}${access.status === "trialing" ? " · trial" : ""}`
              : access.source === "comp"
                ? "Full access, on the house."
                : access.status
                  ? `Last status: ${access.status.replace(/_/g, " ")}`
                  : "Pick a plan to let your AI make videos."}
          </p>
          <div className="mt-auto flex flex-wrap gap-2 pt-8">
            {!access.active && <Link href="/pricing" className="btn-primary">{access.status ? "Renew your plan" : "Choose a plan"}</Link>}
            {billingOn && access.source === "subscription" && (
              <form action={openBillingPortal}>
                <button className="btn-ghost">Manage billing</button>
              </form>
            )}
            {access.active && <Link href="/effects" className="btn-ghost">Your effects</Link>}
            {access.active && <Link href="/styles" className="btn-ghost">Styles</Link>}
          </div>
        </section>

        <section className="panel flex flex-col">
          <p className="label">Need help?</p>
          <p className="panel-title">Talk to us on Discord</p>
          <p className="mt-2 text-sm text-muted">Questions, bugs or ideas: our team answers there.</p>
          <a href={SUPPORT_URL} target="_blank" rel="noopener" className="btn-ghost mt-auto self-start pt-2.5">
            Join the Discord <span aria-hidden>↗</span>
          </a>
        </section>
      </div>

      <section className="panel relative mt-1.5 overflow-hidden">
        <span aria-hidden className="halftone absolute -right-10 -top-10 h-56 w-56 text-ember/50 [mask-image:radial-gradient(circle_at_top_right,#000,transparent_70%)]" />
        <p className="label">Earn with us</p>
        <p className="panel-title">
          Earn <span className="text-ember">30%</span> of every payment you bring in
        </p>
        <div className="mt-6 grid gap-1.5 sm:grid-cols-3">
          {[
            { n: "1", t: "Create a free Whop account", d: "Whop is our payment partner. Sign up at whop.com with the same email you use here." },
            { n: "2", t: "Get your link on Whop", d: "Click the button below and copy the link next to VisualBuff (the copy icon on the right)." },
            { n: "3", t: "Share it and get paid", d: "Track clicks and earnings in Whop under Affiliates, then withdraw to your bank from Whop." },
          ].map((s) => (
            <div key={s.n} className="rounded-xl border border-line bg-ink p-4">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-ember/15 text-sm font-semibold text-ember">{s.n}</span>
              <p className="mt-3 font-medium">{s.t}</p>
              <p className="mt-1 text-sm text-muted">{s.d}</p>
            </div>
          ))}
        </div>
        {access.active ? (
          <div className="mt-6 flex flex-wrap gap-2">
            <a href={WHOP_AFFILIATES} target="_blank" rel="noopener" className="btn-primary">
              Get your link on Whop <span aria-hidden>↗</span>
            </a>
            <a href="https://whop.com" target="_blank" rel="noopener" className="btn-ghost">
              Create a free Whop account <span aria-hidden>↗</span>
            </a>
          </div>
        ) : (
          <Link href="/pricing" className="btn-primary mt-6 inline-flex">Get a plan to start earning</Link>
        )}
      </section>

      <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
        {[
          { label: "Videos started", value: String(projects), line: "Rendered on your computer, no limits" },
          { label: "Styles and effects", value: open ? (open.styles ? String(open.styles.size) : "All") : "—", line: open ? `${included(open.styles, "styles")} · ${included(open.effects, "effects")}` : "Included with a plan" },
          { label: "Computer setup", value: setupDone ? "Done" : "Not yet", line: setupDone ? "Your AI has everything it needs" : "Your AI does it on its first video" },
        ].map((t) => (
          <div key={t.label} className="panel">
            <p className="label">{t.label}</p>
            <p className="text-3xl font-medium tracking-[-0.04em]">{t.value}</p>
            <p className="mt-2 text-xs text-faint">{t.line}</p>
          </div>
        ))}
      </div>

      <section className="panel mt-1.5">
        <p className="label">Recent activity</p>
        {activity.length === 0 ? (
          <p className="text-sm text-muted">Nothing yet. Connect your AI below and ask it for a video.</p>
        ) : (
          <ul className="divide-y divide-line">
            {activity.map((a, i) => (
              <li key={i} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                <span className="min-w-0 truncate" title={a.detail ?? ""}>
                  {ACTIVITY[a.tool] ?? a.tool.replace(/_/g, " ")}
                  {a.detail && <span className="text-muted"> · {a.detail}</span>}
                </span>
                <span className="shrink-0 text-xs text-faint">{fmt(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-1.5 grid grid-cols-1 gap-1.5 lg:grid-cols-2">
        <section className="panel">
          <p className="label">API keys</p>
          <p className="mb-4 text-sm text-muted">For apps that can&apos;t sign in through the browser.</p>
          <NewKeyForm />
          {keys.length > 0 && (
            <div className="mt-6 overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Key</th>
                  <th>Last used</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td>{k.name}</td>
                    <td className="font-mono text-xs text-muted">{k.prefix}…</td>
                    <td className="text-muted">{fmt(k.lastUsedAt)}</td>
                    <td className="text-right">
                      <form action={revokeApiKey}>
                        <input type="hidden" name="id" value={k.id} />
                        <button className="btn-danger btn-sm">Revoke</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </section>

        <section className="panel">
          <p className="label">Connected apps</p>
          {apps.length === 0 ? (
            <p className="text-sm text-muted">No apps signed in with OAuth yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {apps.map((a) => (
                <li key={a.clientId} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p>{a.name}</p>
                    <p className="text-xs text-faint">Last sign-in {fmt(a.lastUsed)}</p>
                  </div>
                  <form action={disconnectApp}>
                    <input type="hidden" name="clientId" value={a.clientId} />
                    <button className="btn-danger btn-sm">Disconnect</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="panel mt-1.5">
        <p className="label">Voice-over</p>
        <p className="mb-4 text-sm text-muted">
          {user.elevenlabsKey
            ? "ElevenLabs is connected with your own API key. Paste a new key to replace it."
            : "Add your ElevenLabs API key so your AI can voice your videos. It is stored encrypted and never shown to your AI."}
        </p>
        <VoiceForm />
        {user.elevenlabsKey && (
          <form action={clearElevenLabsKey} className="mt-3">
            <button className="btn-danger btn-sm">Remove key</button>
          </form>
        )}
      </section>

      <h2 className="headline mt-20">Connect your AI</h2>
      <div className="mt-6">
        <ConnectGuide />
      </div>
    </div>
  );
}
