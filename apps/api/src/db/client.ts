import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { config } from '../config.ts';
import * as schema from './schema.ts';

/**
 * One pool per process. `max` is deliberately small: ten api replicas at 10
 * connections each already fill a default Postgres, and past that the answer
 * is PgBouncer, not a bigger number here.
 */
export const sql = postgres(config.DATABASE_URL, { max: 10, idle_timeout: 30 });
export const db = drizzle(sql, { schema });
export type Db = typeof db;
export { schema };
