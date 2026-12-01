import { sequelize } from '../src/db';
import { parseBoolean, parseSyncMode } from '../src/config';
import { initDatabase, syncSchema } from '../src/database';
import * as seedModule from '../src/seed';

describe('parseSyncMode (DB_SYNC)', () => {
  it('defaults to safe', () => {
    expect(parseSyncMode(undefined)).toBe('safe');
    expect(parseSyncMode('')).toBe('safe');
  });

  it('accepts none, safe and alter (case-insensitive)', () => {
    expect(parseSyncMode('none')).toBe('none');
    expect(parseSyncMode(' SAFE ')).toBe('safe');
    expect(parseSyncMode('Alter')).toBe('alter');
  });

  it('rejects unknown values', () => {
    expect(() => parseSyncMode('force')).toThrow(/Invalid DB_SYNC "force"/);
  });
});

describe('parseBoolean (DB_SEED)', () => {
  it('uses the fallback when empty', () => {
    expect(parseBoolean(undefined, true)).toBe(true);
    expect(parseBoolean('  ', false)).toBe(false);
  });

  it.each(['true', '1', 'yes', 'ON'])('%s → true', (v) => expect(parseBoolean(v, false)).toBe(true));
  it.each(['false', '0', 'no', 'off'])('%s → false', (v) => expect(parseBoolean(v, true)).toBe(false));
});

describe('syncSchema / initDatabase', () => {
  let sync: jest.SpyInstance;
  let seed: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(sequelize, 'authenticate').mockResolvedValue(undefined);
    sync = jest.spyOn(sequelize, 'sync').mockResolvedValue(sequelize);
    seed = jest.spyOn(seedModule, 'seedIfEmpty').mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('none: never touches the schema', async () => {
    await syncSchema('none');
    expect(sync).not.toHaveBeenCalled();
  });

  it('safe: creates missing tables without altering', async () => {
    await syncSchema('safe');
    expect(sync).toHaveBeenCalledWith();
  });

  it('alter: updates tables to match the models', async () => {
    await syncSchema('alter');
    expect(sync).toHaveBeenCalledWith({ alter: true });
  });

  it('uses the configured mode by default (safe)', async () => {
    await syncSchema();
    expect(sync).toHaveBeenCalledWith();
  });

  it('connects, syncs and seeds when DB_SEED is enabled', async () => {
    await initDatabase({ syncMode: 'alter', seed: true });
    expect(sequelize.authenticate).toHaveBeenCalled();
    expect(sync).toHaveBeenCalledWith({ alter: true });
    expect(seed).toHaveBeenCalled();
  });

  it('skips seeding when DB_SEED=false', async () => {
    await initDatabase({ syncMode: 'none', seed: false });
    expect(sync).not.toHaveBeenCalled();
    expect(seed).not.toHaveBeenCalled();
  });

  it('propagates connection errors', async () => {
    jest.spyOn(sequelize, 'authenticate').mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(initDatabase({ syncMode: 'safe', seed: true })).rejects.toThrow('ECONNREFUSED');
    expect(sync).not.toHaveBeenCalled();
  });
});
