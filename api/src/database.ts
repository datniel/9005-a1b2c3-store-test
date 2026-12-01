import { sequelize } from './db';
import { dbConfig, DbSyncMode } from './config';
import { seedIfEmpty } from './seed';
import './models/Product';
import './models/Transaction';
import './models/Delivery';
import './models/DeliveryInfo';

/** Applies the configured schema strategy (see DB_SYNC in config.ts). */
export async function syncSchema(mode: DbSyncMode = dbConfig.syncMode): Promise<void> {
  switch (mode) {
    case 'none':
      console.log('• DB_SYNC=none: schema left untouched');
      return;
    case 'safe':
      await sequelize.sync();
      console.log('✔ DB_SYNC=safe: missing tables created (existing tables unchanged)');
      return;
    case 'alter':
      await sequelize.sync({ alter: true });
      console.log('✔ DB_SYNC=alter: tables updated to match the models');
      return;
  }
}

/** Connects, applies the schema strategy and seeds demo data when enabled. */
export async function initDatabase(options = dbConfig): Promise<void> {
  await sequelize.authenticate();
  console.log('✔ Database connection established');
  await syncSchema(options.syncMode);
  if (options.seed) {
    await seedIfEmpty();
  } else {
    console.log('• DB_SEED=false: demo products not seeded');
  }
}
