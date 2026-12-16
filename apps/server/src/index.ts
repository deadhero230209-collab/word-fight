import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDictionaries } from './dictionary/Dictionary';
import { JsonStore } from './store/Store';
import { createAppServer } from './app';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.API_PORT ?? 4000);
const HOST = process.env.API_HOST ?? '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR ?? path.resolve(here, '../data');
const DB_FILE = process.env.DB_FILE ?? path.join(DATA_DIR, 'db.json');
const CORS_ORIGIN = process.env.CORS_ORIGIN?.split(',') ?? true;

async function main() {
  const t0 = performance.now();
  const dicts = loadDictionaries(DATA_DIR);
  console.log(
    `[dict] common=${dicts.common.size} all_include=${dicts.all_include.size} loaded in ${Math.round(performance.now() - t0)} ms`,
  );

  const store = new JsonStore(DB_FILE);
  const server = await createAppServer({
    store,
    dicts,
    corsOrigin: CORS_ORIGIN,
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
  });

  await server.app.listen({ port: PORT, host: HOST });

  const shutdown = async () => {
    await server.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
