import dotenv from 'dotenv';

dotenv.config();

/**
 * How the API manages the database schema on startup (DB_SYNC):
 * - none:  never touches the schema (use database/schema.sql or migrations).
 * - safe:  creates missing tables only; existing tables are never modified. (default)
 * - alter: updates existing tables to match the models (development only).
 */
export const DB_SYNC_MODES = ['none', 'safe', 'alter'] as const;
export type DbSyncMode = (typeof DB_SYNC_MODES)[number];

export function parseSyncMode(value: string | undefined): DbSyncMode {
  const mode = (value || 'safe').trim().toLowerCase();
  if (!(DB_SYNC_MODES as readonly string[]).includes(mode)) {
    throw new Error(`Invalid DB_SYNC "${value}". Use one of: ${DB_SYNC_MODES.join(', ')}`);
  }
  return mode as DbSyncMode;
}

export function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
}

export const dbConfig = {
  syncMode: parseSyncMode(process.env.DB_SYNC),
  /** Inserts the demo products if they are missing (DB_SEED, default true). */
  seed: parseBoolean(process.env.DB_SEED, true),
};

/** Parses a comma-separated list of origins ("https://a.com, https://b.com"). */
export function parseOrigins(value: string | undefined): string[] {
  return (value || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/** Browser origins allowed to call the API (CORS_ORIGIN). Empty = any origin. */
export const corsOrigins = parseOrigins(process.env.CORS_ORIGIN);

/** Fees applied to every purchase (COP). */
export const fees = {
  /** Base fee always added to the purchase. */
  baseFee: Number(process.env.BASE_FEE) || 5000,
  /** Flat delivery fee. */
  deliveryFee: Number(process.env.DELIVERY_FEE) || 12000,
};

/**
 * Wompi sandbox configuration. When the keys are not set, payments are
 * resolved by a local simulator that follows the Wompi sandbox test-card rules.
 */
export const wompiConfig = {
  apiUrl: process.env.WOMPI_API_URL || 'https://sandbox.wompi.co/v1',
  publicKey: process.env.WOMPI_PUBLIC_KEY || '',
  integritySecret: process.env.WOMPI_INTEGRITY_SECRET || '',
  get enabled() {
    return Boolean(this.publicKey && this.integritySecret);
  },
};
