import postgres from 'postgres';
const url = process.env.DATABASE_URL;
const sql = postgres(url.replace(':6543/', ':5432/'), { prepare: false, fetch_types: false });
try {
  await sql`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "checkout_locked_until" timestamp with time zone`;
  console.log('0014 applied');
} catch (e) { console.error('0014 err', e.message); }
try {
  await sql`ALTER TABLE "engines" ADD COLUMN IF NOT EXISTS "current_version_id" uuid REFERENCES "engine_versions"("id") ON DELETE SET NULL`;
  console.log('0015 applied');
} catch (e) { console.error('0015 err', e.message); }
// record migrations if not present
const rows = await sql`select hash from drizzle.__drizzle_migrations`;
const hashes = rows.map(r=>r.hash);
const crypto = await import('node:crypto');
const fs = await import('node:fs');
for (const tag of ['0014_checkout_lock','0015_engine_current_version_fk']) {
  const content = fs.readFileSync(`./drizzle/${tag}.sql`,'utf8');
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  if (!hashes.includes(hash)) {
    const when = tag==='0014_checkout_lock' ? 1796919977315 : 1796922240360;
    await sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${hash}, ${when})`;
    console.log('recorded', tag);
  }
}
await sql.end();
