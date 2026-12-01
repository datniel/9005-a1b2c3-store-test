import request from 'supertest';
import { parseOrigins } from '../src/config';

describe('parseOrigins (CORS_ORIGIN)', () => {
  it('returns an empty list when unset', () => {
    expect(parseOrigins(undefined)).toEqual([]);
    expect(parseOrigins(' ')).toEqual([]);
  });

  it('splits, trims and removes trailing slashes', () => {
    expect(parseOrigins(' https://a.com/ , https://b.com,, ')).toEqual([
      'https://a.com',
      'https://b.com',
    ]);
  });
});

describe('CORS', () => {
  const ORIGINAL_ENV = process.env;
  afterEach(() => {
    process.env = ORIGINAL_ENV;
    jest.resetModules();
  });

  function loadApp(corsOrigin: string) {
    process.env = { ...ORIGINAL_ENV, CORS_ORIGIN: corsOrigin };
    let app!: typeof import('../src/app').app;
    jest.isolateModules(() => {
      app = require('../src/app').app;
    });
    return app;
  }

  it('allows any origin when CORS_ORIGIN is empty', async () => {
    const res = await request(loadApp('')).get('/api/health').set('Origin', 'https://evil.com');
    expect(res.headers['access-control-allow-origin']).toBe('https://evil.com');
  });

  it('only allows the configured origins', async () => {
    const app = loadApp('https://test-nova-store.datniel.com');

    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'https://test-nova-store.datniel.com');
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://test-nova-store.datniel.com'
    );

    const blocked = await request(app).get('/api/health').set('Origin', 'https://evil.com');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers the preflight for the allowed origin', async () => {
    const res = await request(loadApp('https://test-nova-store.datniel.com'))
      .options('/api/transactions')
      .set('Origin', 'https://test-nova-store.datniel.com')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://test-nova-store.datniel.com');
  });
});
