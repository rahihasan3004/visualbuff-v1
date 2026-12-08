import { getSettings } from "@/lib/settings";
import { syncMembership, verifyWhop, WHOP_EVENTS } from "@/lib/whop";

export async function POST(req: Request) {
  const secret = (await getSettings()).whop.webhookSecret;
  if (!secret) return new Response("Webhook secret not configured", { status: 503 });
  const body = await req.text();
  if (!verifyWhop(body, req.headers, secret)) return new Response("Invalid signature", { status: 400 });

  const event = JSON.parse(body);
  if (WHOP_EVENTS.includes(event.type)) await syncMembership(event.data);
  return Response.json({ received: true });
}
