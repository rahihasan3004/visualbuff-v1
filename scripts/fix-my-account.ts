// One-off repair: gives an account access for a Whop membership whose webhook was dropped.
// Usage: npx tsx scripts/fix-my-account.ts [email] [membershipId]
// The plan id is taken from a pending membership row, WHOP_PLAN_ID, or the first active plan with a price id.
import { existsSync } from "node:fs";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { and, eq, isNotNull } from "drizzle-orm";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "../src/db/schema";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const EMAIL = (process.argv[2] ?? "softgrowerbd@gmail.com").trim().toLowerCase();
const MEMBERSHIP_ID = process.argv[3] ?? "mem_leySER0pvgFc71";

function connect() {
  const url = process.env.DATABASE_URL;
  if (url) return drizzlePg(postgres(url, { max: 1, prepare: false }), { schema });
  return drizzlePglite(new PGlite(process.env.PGLITE_DIR ?? ".data/pglite"), { schema }) as unknown as ReturnType<typeof drizzlePg>;
}

async function main() {
  const db = connect();

  // 1. The account: kept if it exists, created verified if it does not.
  let [user] = await db.select().from(schema.users).where(eq(schema.users.email, EMAIL));
  if (!user) {
    [user] = await db
      .insert(schema.users)
      .values({ email: EMAIL, emailVerified: true })
      .returning();
    console.log(`Created user ${user.email} (${user.id}), email verified.`);
  } else {
    console.log(`Found user ${user.email} (${user.id}).`);
  }

  // 2. The plan: a pending row from the webhook is the best source of the Whop plan id.
  const [pending] = await db
    .select()
    .from(schema.pendingMemberships)
    .where(eq(schema.pendingMemberships.id, MEMBERSHIP_ID));
  const pendingPlanId = (pending?.data as { plan?: { id?: string } } | undefined)?.plan?.id;

  let priceId = process.env.WHOP_PLAN_ID || pendingPlanId || "";
  let plan = priceId
    ? (await db.select().from(schema.plans).where(eq(schema.plans.stripePriceId, priceId)).limit(1))[0]
    : undefined;
  if (!plan) {
    [plan] = await db
      .select()
      .from(schema.plans)
      .where(and(eq(schema.plans.active, true), isNotNull(schema.plans.stripePriceId)));
    if (plan?.stripePriceId) priceId = plan.stripePriceId;
  }
  if (!plan || !priceId) {
    throw new Error("No plan has a Whop plan id. Set WHOP_PLAN_ID=plan_… and run again.");
  }

  // 3. The subscription, active for the plan's billing period.
  const start = new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + (plan.intervalMonths || 1));
  const values = {
    userId: user.id,
    status: "active",
    priceId,
    currentPeriodStart: start,
    currentPeriodEnd: end,
    cancelAtPeriodEnd: false,
    updatedAt: new Date(),
  };
  await db
    .insert(schema.subscriptions)
    .values({ id: MEMBERSHIP_ID, ...values })
    .onConflictDoUpdate({ target: schema.subscriptions.id, set: values });

  // 4. A pending copy of this payment is no longer needed.
  await db.delete(schema.pendingMemberships).where(eq(schema.pendingMemberships.id, MEMBERSHIP_ID));

  console.log(`Subscription ${MEMBERSHIP_ID} is active for ${user.email}.`);
  console.log(`Plan: ${plan.name} (${priceId})`);
  console.log(`Paid period: ${start.toISOString()} to ${end.toISOString()}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error("Fix failed:", err);
    process.exit(1);
  },
);
