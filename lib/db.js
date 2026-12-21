import {neon} from '@neondatabase/serverless';
export function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL missing');
  return neon(process.env.DATABASE_URL);
}
export async function content() {
  const sql = database();
  const rows = await sql`SELECT document FROM portfolio_entries ORDER BY position`;
  return rows.map(row => row.document);
}
export async function updateContent(action, entry) {
  const sql = database();
  const queries = [sql`SELECT pg_advisory_xact_lock(70918471)`];
  if (action === 'publish') {
    if (['profile', 'contact'].includes(entry.section)) {
      queries.push(sql`DELETE FROM portfolio_entries WHERE document->>'section' = ${entry.section} AND id <> ${entry.id}`);
    }
    queries.push(sql`INSERT INTO portfolio_entries (id, document) VALUES (${entry.id}, ${JSON.stringify(entry)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET document = EXCLUDED.document`);
  } else queries.push(sql`DELETE FROM portfolio_entries WHERE id = ${entry.id}`);
  queries.push(sql`SELECT document FROM portfolio_entries ORDER BY position`);
  const results = await sql.transaction(queries);
  return results.at(-1).map(row => row.document);
}
