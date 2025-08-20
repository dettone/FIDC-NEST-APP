import { AppDataSource } from '../src/data-source';

async function main() {
  await AppDataSource.initialize();
  try {
    const res = await AppDataSource.runMigrations();
    console.log('Migrations run:', res.map(m => m.name));
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
