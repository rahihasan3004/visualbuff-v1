import postgres from 'postgres';
const url = process.env.DATABASE_URL;
const sql = postgres(url.replace(':6543/', ':5432/'), { prepare: false, fetch_types: false });
const rows = await sql`select id, name, active, stripe_price_id, style_limit, effect_limit from plans where active=true`;
console.log(JSON.stringify(rows, null, 2));
await sql.end();
