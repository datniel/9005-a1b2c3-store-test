import {
  luhnCheck,
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  isValidExpiry,
} from '../src/cardUtils';

describe('luhnCheck', () => {
  it('accepts valid card numbers', () => {
    expect(luhnCheck('4242424242424242')).toBe(true);
    expect(luhnCheck('5555 5555 5555 4444')).toBe(true);
  });
  it('rejects invalid checksums and lengths', () => {
    expect(luhnCheck('4111111111111112')).toBe(false);
    expect(luhnCheck('4242')).toBe(false);
    expect(luhnCheck('42424242424242424242')).toBe(false);
  });
});

describe('detectCardBrand', () => {
  it('returns UNKNOWN for empty input', () => expect(detectCardBrand('')).toBe('UNKNOWN'));
  it('detects VISA from the first digit', () => expect(detectCardBrand('4')).toBe('VISA'));
  it('detects MasterCard 51-55', () => expect(detectCardBrand('53')).toBe('MASTERCARD'));
  it('detects MasterCard 2221-2720 with 4+ digits', () => {
    expect(detectCardBrand('2221')).toBe('MASTERCARD');
    expect(detectCardBrand('2720 0000')).toBe('MASTERCARD');
    expect(detectCardBrand('2721')).toBe('UNKNOWN');
  });
  it('anticipates MasterCard on a partial 22-27 prefix', () => {
    expect(detectCardBrand('22')).toBe('MASTERCARD');
    expect(detectCardBrand('27')).toBe('MASTERCARD');
    expect(detectCardBrand('28')).toBe('UNKNOWN');
  });
  it('returns UNKNOWN for other brands', () => {
    expect(detectCardBrand('3')).toBe('UNKNOWN');
    expect(detectCardBrand('378282246310005')).toBe('UNKNOWN');
  });
});

describe('formatters', () => {
  it('groups card digits in blocks of 4 and strips non-digits', () => {
    expect(formatCardNumber('4242-4242a4242 4242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('12345678901234567890123')).toBe('1234 5678 9012 3456 789');
  });
  it('formats expiry as MM/YY', () => {
    expect(formatExpiry('1')).toBe('1');
    expect(formatExpiry('12')).toBe('12');
    expect(formatExpiry('1228')).toBe('12/28');
    expect(formatExpiry('12/289')).toBe('12/28');
  });
});

describe('isValidExpiry', () => {
  beforeAll(() => jest.useFakeTimers().setSystemTime(new Date('2026-06-15T12:00:00')));
  afterAll(() => jest.useRealTimers());

  it('validates MM/YY future dates', () => {
    expect(isValidExpiry('06/26')).toBe(true);
    expect(isValidExpiry('12/30')).toBe(true);
    expect(isValidExpiry('05/26')).toBe(false);
    expect(isValidExpiry('13/30')).toBe(false);
    expect(isValidExpiry('1230')).toBe(false);
  });
});
