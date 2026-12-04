import { resolve } from 'node:path';
import { Pool } from 'pg';
import { migrateAndClose } from '../db/index.js';
import { TEST_DATABASE_URL } from './constants.js';

const ADMIN_URL = 'postgres://focusly:focusly@localhost:5432/postgres';

/**
 * Kjøres én gang før alle testfiler: oppretter focusly_test (om den mangler)
 * og migrerer den til siste skjema. Krever `docker compose up -d`.
 */
export default async function setup(): Promise<void> {
  const admin = new Pool({ connectionString: ADMIN_URL, max: 1 });
  try {
    await admin.query('CREATE DATABASE focusly_test');
  } catch (error) {
    if (!(error instanceof Error && error.message.includes('already exists'))) throw error;
  } finally {
    await admin.end();
  }
  await migrateAndClose(TEST_DATABASE_URL, resolve(import.meta.dirname, '../../drizzle'));
}
