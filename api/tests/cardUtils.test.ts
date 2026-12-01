import { luhnCheck, detectCardBrand, isValidExpiry } from '../src/cardUtils';

describe('luhnCheck', () => {
  it.each(['4242424242424242', '4111111111111111', '5555555555554444', '4242 4242 4242 4242'])(
    'accepts valid number %s',
    (n) => expect(luhnCheck(n)).toBe(true)
  );

  it('rejects numbers with a bad checksum', () => {
    expect(luhnCheck('4111111111111112')).toBe(false);
  });

  it('rejects numbers that are too short or too long', () => {
    expect(luhnCheck('424242424242')).toBe(false);
    expect(luhnCheck('42424242424242424242')).toBe(false);
  });
});

describe('detectCardBrand', () => {
  it('detects VISA', () => expect(detectCardBrand('4242424242424242')).toBe('VISA'));
  it('detects MasterCard 51-55 range', () =>
    expect(detectCardBrand('5555555555554444')).toBe('MASTERCARD'));
  it('detects MasterCard 2221-2720 range', () =>
    expect(detectCardBrand('2223003122003222')).toBe('MASTERCARD'));
  it('returns UNKNOWN for other brands', () => {
    expect(detectCardBrand('378282246310005')).toBe('UNKNOWN');
    expect(detectCardBrand('2721000000000000')).toBe('UNKNOWN');
  });
});

describe('isValidExpiry', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-15T12:00:00Z'));
  });
  afterAll(() => jest.useRealTimers());

  it('accepts a future date', () => expect(isValidExpiry('12/28')).toBe(true));
  it('accepts the current month', () => expect(isValidExpiry('06/26')).toBe(true));
  it('rejects a past date', () => expect(isValidExpiry('05/26')).toBe(false));
  it('rejects an invalid month', () => {
    expect(isValidExpiry('13/28')).toBe(false);
    expect(isValidExpiry('00/28')).toBe(false);
  });
  it('rejects a malformed value', () => {
    expect(isValidExpiry('1228')).toBe(false);
    expect(isValidExpiry('')).toBe(false);
  });
});
