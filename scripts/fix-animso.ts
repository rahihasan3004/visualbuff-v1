// One-off repair: activates an account whose 100% discounted Whop payment sent no plan id.
// Usage: npx tsx scripts/fix-animso.ts
import { existsSync } from "node:fs";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "../src/db/schema";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const EMAIL = "animso.official@gmail.com";
const PLAN_ID = "plan_zCcHV1f7Met1G";
const SUBSCRIPTION_ID = "mem_manual_animso";

function connect() {
  const url = process.env.DATABASE_URL;
  if (url) return drizzlePg(postgres(url, { max: 1, prepare: false }), { schema });
  return drizzlePglite(new PGlite(process.env.PGLITE_DIR ?? ".data/pglite"), { schema }) as unknown as ReturnType<typeof drizzlePg>;
}

async function main() {
  const db = connect();

  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, EMAIL));
  if (!user) throw new Error(`No user with email ${EMAIL}.`);
  console.log(`Found user ${user.email} (${user.id}).`);

  const [plan] = await db.select().from(schema.plans).where(eq(schema.plans.stripePriceId, PLAN_ID));
  if (!plan) throw new Error(`No plan has the Whop plan id ${PLAN_ID}.`);
  console.log(`Found plan ${plan.name} (${PLAN_ID}).`);

  const start = new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + (plan.intervalMonths || 1));
  const values = {
    userId: user.id,
    status: "active",
    priceId: PLAN_ID,
    currentPeriodStart: start,
    currentPeriodEnd: end,
    cancelAtPeriodEnd: false,
    updatedAt: new Date(),
  };
  await db
    .insert(schema.subscriptions)
    .values({ id: SUBSCRIPTION_ID, ...values })
    .onConflictDoUpdate({ target: schema.subscriptions.id, set: values });

  console.log(`Subscription ${SUBSCRIPTION_ID} is active for ${user.email}.`);
  console.log(`Plan: ${plan.name} (${PLAN_ID})`);
  console.log(`Paid period: ${start.toISOString()} to ${end.toISOString()}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error("Fix failed:", err);
    process.exit(1);
  },
);
