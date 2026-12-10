import { getSettings } from "@/lib/settings";
import { syncMembership, verifyWhop, WHOP_EVENTS } from "@/lib/whop";

export async function POST(req: Request) {
  const secret = (await getSettings()).whop.webhookSecret;
  if (!secret) return new Response("Webhook secret not configured", { status: 503 });
  const body = await req.text();
  if (!verifyWhop(body, req.headers, secret)) return new Response("Invalid signature", { status: 400 });

  // A malformed body must not throw a 500: answer 400 so Whop stops retrying it.
  let event: { type?: unknown; data?: unknown };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (typeof event?.type === "string" && WHOP_EVENTS.includes(event.type) && event.data) {
    await syncMembership(event.data as Parameters<typeof syncMembership>[0]);
  }
  return Response.json({ received: true });
}
