import postgres from 'postgres';
const url = process.env.DATABASE_URL;
const sql = postgres(url.replace(':6543/', ':5432/'), { prepare: false, fetch_types: false });
await sql`update users set comp_access=true where id='fead7617-a493-4aa9-8a38-42e8f00b3faa'`;
console.log('done');
await sql.end();
