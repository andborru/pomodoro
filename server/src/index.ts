import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from './config.js';
import { buildApp } from './app.js';
import { migrateAndClose } from './db/index.js';

async function main(): Promise<void> {
  const config = loadConfig();
  if (config.runMigrations) {
    // Migrasjonsmappen ligge i server/drizzle. I dev (tsx fra server/) finnes den
    // via cwd; i kompilert drift (dist) er ikke src-mappen til stede, så vi
    // leter i begge kandidatene. Serveren skal startes fra server/-mappen.
    const candidates = [resolve(process.cwd(), 'drizzle'), resolve(import.meta.dirname, '../drizzle')];
    const migrationsFolder = candidates.find((dir) => existsSync(dir));
    if (migrationsFolder == null) {
      throw new Error('Finner ikke drizzle-migrasjoner (server/drizzle).');
    }
    await migrateAndClose(config.migrationDatabaseUrl ?? config.databaseUrl, migrationsFolder);
  }
  const app = await buildApp({ config });
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Focusly API lytter på http://${config.host}:${config.port}`);

  const shutdown = async (): Promise<void> => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((error) => {
  console.error('Kunne ikke starte serveren:', error);
  process.exit(1);
});
