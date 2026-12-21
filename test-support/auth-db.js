import {PGlite} from '@electric-sql/pglite';
import {Kysely, PostgresDialect} from 'kysely';
export function authDatabase() {
  const pg = new PGlite();
  const client = {release() {}, async query(text, values) {
    const result = await pg.query(typeof text === 'object' ? text.text : text, typeof text === 'object' ? text.values : values);
    return {...result, command: typeof text === 'string' ? text.split(' ')[0].toUpperCase() : '', rowCount: result.affectedRows ?? result.rows.length};
  }};
  const pool = {connect: async () => client, end: async () => pg.close()};
  return {pg, db: new Kysely({dialect: new PostgresDialect({pool})})};
}
