describe('config', () => {
  const ORIGINAL_ENV = process.env;

  afterEach(() => {
    process.env = ORIGINAL_ENV;
    jest.resetModules();
  });

  function loadConfig(env: Record<string, string | undefined>) {
    process.env = { ...ORIGINAL_ENV, ...env };
    let config!: typeof import('../src/config');
    jest.isolateModules(() => {
      config = require('../src/config');
    });
    return config;
  }

  it('uses default fees and disables Wompi without keys', () => {
    const { fees, wompiConfig } = loadConfig({
      BASE_FEE: '',
      DELIVERY_FEE: '',
      WOMPI_PUBLIC_KEY: '',
      WOMPI_INTEGRITY_SECRET: '',
      WOMPI_API_URL: '',
    });
    expect(fees).toEqual({ baseFee: 5000, deliveryFee: 12000 });
    expect(wompiConfig.enabled).toBe(false);
    expect(wompiConfig.apiUrl).toBe('https://sandbox.wompi.co/v1');
  });

  it('reads fees and Wompi keys from the environment', () => {
    const { fees, wompiConfig } = loadConfig({
      BASE_FEE: '1000',
      DELIVERY_FEE: '2000',
      WOMPI_PUBLIC_KEY: 'pub_test_x',
      WOMPI_INTEGRITY_SECRET: 'secret',
      WOMPI_API_URL: 'http://wompi.local/v1',
    });
    expect(fees).toEqual({ baseFee: 1000, deliveryFee: 2000 });
    expect(wompiConfig.enabled).toBe(true);
    expect(wompiConfig.apiUrl).toBe('http://wompi.local/v1');
  });
});
