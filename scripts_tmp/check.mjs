import postgres from 'postgres';
const url = process.env.DATABASE_URL;
const sql = postgres(url.replace(':6543/', ':5432/'), { prepare: false, fetch_types: false });
const rows = await sql`select * from drizzle.__drizzle_migrations order by id`;
console.log(JSON.stringify(rows, null, 2));
const cols = await sql`select column_name from information_schema.columns where table_name='users' and column_name='checkout_locked_until'`;
console.log('col exists:', cols.length);
await sql.end();
