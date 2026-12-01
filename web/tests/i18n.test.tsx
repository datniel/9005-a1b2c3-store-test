import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { I18nProvider, useI18n } from '../src/i18n';
import { dictionaries } from '../src/i18n/translations';
import { products } from './setup/testUtils';

const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

function mockNavigatorLanguage(lang: string | undefined) {
  jest.spyOn(window.navigator, 'language', 'get').mockReturnValue(lang as string);
}

describe('I18nProvider', () => {
  it('uses the saved language from localStorage', () => {
    localStorage.setItem('store.lang', 'en');
    const { result } = renderHook(() => useI18n(), { wrapper });
    expect(result.current.lang).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('falls back to the browser language (Spanish)', () => {
    mockNavigatorLanguage('es-CO');
    const { result } = renderHook(() => useI18n(), { wrapper });
    expect(result.current.lang).toBe('es');
  });

  it('falls back to English for non-Spanish browsers', () => {
    mockNavigatorLanguage('fr-FR');
    const { result } = renderHook(() => useI18n(), { wrapper });
    expect(result.current.lang).toBe('en');
  });

  it('ignores invalid saved values', () => {
    localStorage.setItem('store.lang', 'de');
    mockNavigatorLanguage(undefined);
    const { result } = renderHook(() => useI18n(), { wrapper });
    expect(result.current.lang).toBe('en');
  });

  it('switches language, persists it and updates <html lang>', () => {
    localStorage.setItem('store.lang', 'es');
    const { result } = renderHook(() => useI18n(), { wrapper });
    act(() => result.current.setLang('en'));
    expect(result.current.lang).toBe('en');
    expect(result.current.t).toBe(dictionaries.en);
    expect(localStorage.getItem('store.lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('keeps working when localStorage is unavailable', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    mockNavigatorLanguage('es');
    const { result } = renderHook(() => useI18n(), { wrapper });
    expect(result.current.lang).toBe('es');
    act(() => result.current.setLang('en'));
    expect(result.current.lang).toBe('en');
  });

  it('formats money in COP per locale', () => {
    localStorage.setItem('store.lang', 'es');
    const { result } = renderHook(() => useI18n(), { wrapper });
    const es = result.current.formatMoney(349900);
    expect(es).toMatch(/349\.900/);
    act(() => result.current.setLang('en'));
    expect(result.current.formatMoney(349900)).toMatch(/349,900/);
  });

  it('returns product text in the active language with Spanish fallback', () => {
    localStorage.setItem('store.lang', 'en');
    const { result } = renderHook(() => useI18n(), { wrapper });
    expect(result.current.productText(products[1]).description).toBe('Smart watch');
    // No English translation → Spanish text
    expect(result.current.productText(products[2])).toEqual({
      name: 'Nova Mechanical Keyboard',
      description: 'Teclado mecánico',
    });
    act(() => result.current.setLang('es'));
    expect(result.current.productText(products[1]).description).toBe('Reloj inteligente');
  });

  it('throws when used outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const Broken = () => {
      useI18n();
      return null;
    };
    expect(() => render(<Broken />)).toThrow(/I18nProvider/);
  });
});

describe('dictionaries', () => {
  it('have the same keys in both languages', () => {
    const keys = (obj: object, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
      );
    expect(keys(dictionaries.en).sort()).toEqual(keys(dictionaries.es).sort());
  });

  it('pluralize correctly', () => {
    expect(dictionaries.es.product.available(1)).toBe('1 unidad disponible');
    expect(dictionaries.es.product.available(3)).toBe('3 unidades disponibles');
    expect(dictionaries.en.product.available(1)).toBe('1 unit available');
    expect(dictionaries.en.summary.units(2)).toBe('2 units');
    expect(dictionaries.es.summary.units(1)).toBe('1 unidad');
  });

  it('render screen text via the provider', () => {
    localStorage.setItem('store.lang', 'en');
    const Show = () => <p>{useI18n().t.product.payWithCard}</p>;
    render(<Show />, { wrapper });
    expect(screen.getByText('Pay with credit card')).toBeInTheDocument();
  });
});
