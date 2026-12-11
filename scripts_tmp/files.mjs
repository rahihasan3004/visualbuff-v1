import postgres from 'postgres';
const url = process.env.DATABASE_URL;
const sql = postgres(url.replace(':6543/', ':5432/'), { prepare: false, fetch_types: false });
const rows = await sql`select id, item_id, path from library_files limit 3`;
console.log(JSON.stringify(rows));
await sql.end();
