import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { storeApi } from '../../src/store/api';
import { I18nProvider } from '../../src/i18n';
import type { Product, Transaction } from '../../src/types';

// ---------- Fixtures ----------
export const products: Product[] = [
  {
    id: 1,
    name: 'Nova Wireless Headphones',
    description: 'Audífonos inalámbricos',
    nameEn: 'Nova Wireless Headphones',
    descriptionEn: 'Wireless headphones',
    price: 349900,
    stock: 4,
    imageUrl: 'https://img/1.jpg',
  },
  {
    id: 2,
    name: 'Nova Smart Watch',
    description: 'Reloj inteligente',
    nameEn: 'Nova Smart Watch',
    descriptionEn: 'Smart watch',
    price: 459900,
    stock: 7,
    imageUrl: 'https://img/2.jpg',
  },
  {
    id: 3,
    name: 'Nova Mechanical Keyboard',
    description: 'Teclado mecánico',
    nameEn: null,
    descriptionEn: null,
    price: 289900,
    stock: 0,
    imageUrl: null,
  },
];

export const fees = { baseFee: 5000, deliveryFee: 12000 };

export function makeTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 10,
    reference: 'TX-123-ABCDEF',
    status: 'PENDING',
    statusMessage: null,
    productId: 2,
    quantity: 1,
    productAmount: 459900,
    baseFee: 5000,
    deliveryFee: 12000,
    total: 476900,
    cardBrand: 'VISA',
    cardLastFour: '4242',
    customerEmail: 'ana@mail.com',
    deliveryAddress: 'Calle 1 # 2-3',
    deliveryCity: 'Bogotá',
    createdAt: '2026-11-30T00:00:00Z',
    updatedAt: '2026-11-30T00:00:00Z',
    ...overrides,
  };
}

// ---------- Fake backend ----------
type Reply = { status?: number; body: unknown } | ((req: { body: unknown }) => { status?: number; body: unknown });
export type Routes = Record<string, Reply>; // key: "GET /api/products"

export interface ApiCall {
  method: string;
  path: string;
  body: unknown;
}

/** Replaces global fetch with a router keyed by "METHOD /path". Returns the recorded calls. */
export function mockApi(routes: Routes) {
  const calls: ApiCall[] = [];
  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(request.url).pathname;
    const text = await request.text();
    const body = text ? JSON.parse(text) : undefined;
    calls.push({ method: request.method, path, body });

    const route = routes[`${request.method} ${path}`];
    if (!route) return new Response(JSON.stringify({ error: 'no route' }), { status: 404 });
    const reply = typeof route === 'function' ? route({ body }) : route;
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return { calls, fetchMock };
}

/** Default happy-path backend. */
export function defaultRoutes(extra: Routes = {}): Routes {
  return {
    'GET /api/products': { body: products },
    'GET /api/products/1': { body: products[0] },
    'GET /api/products/2': { body: products[1] },
    'GET /api/products/3': { body: products[2] },
    'GET /api/fees': { body: fees },
    'GET /api/delivery-info': { body: null },
    ...extra,
  };
}

// ---------- Render ----------
export function makeStore() {
  return configureStore({
    reducer: { [storeApi.reducerPath]: storeApi.reducer },
    middleware: (gDM) => gDM().concat(storeApi.middleware),
  });
}

export function renderWithProviders(
  ui: ReactElement,
  {
    route = '/' as string | { pathname: string; state?: unknown },
    lang = 'es' as 'es' | 'en',
  } = {}
) {
  localStorage.setItem('store.lang', lang);
  const store = makeStore();
  const result = render(
    <Provider store={store}>
      <I18nProvider>
        <MemoryRouter
          initialEntries={[route]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          {ui}
        </MemoryRouter>
      </I18nProvider>
    </Provider>
  );
  return { store, ...result };
}
