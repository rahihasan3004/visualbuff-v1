import { getSettings } from "@/lib/settings";
const s = await getSettings();
console.log(JSON.stringify({ webhookSecret: s.whop.webhookSecret, apiKey: s.whop.apiKey ? "[set]" : "" }));
