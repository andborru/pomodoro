import { resolve } from 'node:path';
import { loadConfig } from '../config.js';
import { migrateAndClose } from './index.js';

/** Kjører ventende migrasjoner. `npm run migrate` */
async function main(): Promise<void> {
  const config = loadConfig();
  const folder = resolve(import.meta.dirname, '../../drizzle');
  console.log(`Kjører migrasjoner mot ${config.databaseUrl.replace(/:[^:@/]+@/, ':***@')}`);
  await migrateAndClose(config.databaseUrl, folder);
  console.log('Migrasjoner fullført.');
}

main().catch((error) => {
  console.error('Migrering feilet:', error);
  process.exit(1);
});
