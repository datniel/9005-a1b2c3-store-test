import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Product } from '../types';
import { dictionaries, type Dictionary, type Lang } from './translations';

export { LANGS, type Lang } from './translations';

const STORAGE_KEY = 'store.lang';

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Dictionary;
  /** Formatea un monto en pesos colombianos según el idioma activo. */
  formatMoney: (amount: number) => string;
  /** Nombre y descripción del producto en el idioma activo (con respaldo en español). */
  productText: (product: Product) => { name: string; description: string };
}

const I18nContext = createContext<I18nContextValue | null>(null);

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    // localStorage no disponible: usar el idioma del navegador
  }
  return navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // sin persistencia: el idioma se mantiene solo en esta sesión
    }
  }, []);

  const value = useMemo<I18nContextValue>(() => {
    const t = dictionaries[lang];
    const money = new Intl.NumberFormat(t.locale, {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    });
    return {
      lang,
      setLang,
      t,
      formatMoney: (amount) => money.format(amount),
      productText: (product) =>
        lang === 'en'
          ? {
              name: product.nameEn || product.name,
              description: product.descriptionEn || product.description,
            }
          : { name: product.name, description: product.description },
    };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
