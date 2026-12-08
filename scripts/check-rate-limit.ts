// Checks the shared attempt counter on the local database. Run: npx tsx --conditions=react-server scripts/check-rate-limit.ts
import assert from "node:assert";
import { overLimit } from "../src/lib/rate-limit";

async function main() {
  const key = `check:${Date.now()}`;
  for (let i = 0; i < 3; i++) assert.equal(await overLimit(key, 3, 1), false, `attempt ${i + 1} is allowed`);
  assert.equal(await overLimit(key, 3, 1), true, "attempt 4 is blocked");
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal(await overLimit(key, 3, 1), false, "the count restarts after the window");
  console.log("Rate limit OK");
  process.exit(0);
}

main();
