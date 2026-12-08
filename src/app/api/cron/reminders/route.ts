import { and, between, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { subscriptions, users } from "@/db/schema";
import { ACTIVE_STATUSES } from "@/lib/access";
import { sendEmail } from "@/lib/notify";
import { reconcileMemberships } from "@/lib/whop";

export const maxDuration = 60;

// Vercel Cron calls this daily with CRON_SECRET. Marking the period first means a retry can't email twice.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const whop = await reconcileMemberships();

  const soon = await db
    .select({ id: subscriptions.id, end: subscriptions.currentPeriodEnd, cancelling: subscriptions.cancelAtPeriodEnd, email: users.email, name: users.name })
    .from(subscriptions)
    .innerJoin(users, eq(users.id, subscriptions.userId))
    .where(
      and(
        inArray(subscriptions.status, ACTIVE_STATUSES),
        between(subscriptions.currentPeriodEnd, new Date(), new Date(Date.now() + 3 * 86400_000)),
        or(isNull(subscriptions.remindedFor), ne(subscriptions.remindedFor, subscriptions.currentPeriodEnd)),
      ),
    );
  for (const s of soon) {
    await db.update(subscriptions).set({ remindedFor: s.end }).where(eq(subscriptions.id, s.id));
    const date = s.end!.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
    await sendEmail(s.cancelling ? "planEnding" : "planRenewing", s.email, { name: s.name, date });
  }
  return Response.json({ reminded: soon.length, whop });
}
