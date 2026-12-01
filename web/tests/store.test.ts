import { storeApi } from '../src/store/api';
import { store as appStore } from '../src/store';
import { defaultRoutes, makeStore, makeTransaction, mockApi, products } from './setup/testUtils';

const card = { number: '4242424242424242', holder: 'Ana', expiry: '12/30', cvc: '123' };

describe('storeApi', () => {
  it('the app store registers the API reducer', () => {
    expect(appStore.getState()).toHaveProperty(storeApi.reducerPath);
  });

  it('fetches products, a product, fees and delivery info', async () => {
    const { calls } = mockApi(defaultRoutes());
    const store = makeStore();

    const list = await store.dispatch(storeApi.endpoints.getProducts.initiate());
    const one = await store.dispatch(storeApi.endpoints.getProduct.initiate(2));
    const fees = await store.dispatch(storeApi.endpoints.getFees.initiate());
    const info = await store.dispatch(storeApi.endpoints.getDeliveryInfo.initiate());

    expect(list.data).toEqual(products);
    expect(one.data).toEqual(products[1]);
    expect(fees.data).toEqual({ baseFee: 5000, deliveryFee: 12000 });
    expect(info.data).toBeNull();
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'GET /api/products',
      'GET /api/products/2',
      'GET /api/fees',
      'GET /api/delivery-info',
    ]);
  });

  it('caches queries (no second request)', async () => {
    const { calls } = mockApi(defaultRoutes());
    const store = makeStore();
    await store.dispatch(storeApi.endpoints.getProducts.initiate());
    await store.dispatch(storeApi.endpoints.getProducts.initiate());
    expect(calls).toHaveLength(1);
  });

  it('creates a transaction with POST /api/transactions', async () => {
    const payload = {
      productId: 2,
      quantity: 1,
      card,
      customer: { email: 'a@b.co' },
      delivery: { address: 'x', city: 'y', phone: '3001234567' },
    };
    const { calls } = mockApi({ 'POST /api/transactions': { status: 201, body: makeTransaction() } });
    const store = makeStore();
    const result = await store.dispatch(storeApi.endpoints.createTransaction.initiate(payload));
    expect(result).toHaveProperty('data.status', 'PENDING');
    expect(calls[0]).toEqual({ method: 'POST', path: '/api/transactions', body: payload });
  });

  it('paying invalidates products and delivery info so they are refetched', async () => {
    const { calls } = mockApi(
      defaultRoutes({
        'POST /api/transactions/10/pay': {
          body: { transaction: makeTransaction({ status: 'APPROVED' }), product: { id: 2, stock: 6 } },
        },
      })
    );
    const store = makeStore();
    const productsSub = store.dispatch(storeApi.endpoints.getProducts.initiate());
    const infoSub = store.dispatch(storeApi.endpoints.getDeliveryInfo.initiate());
    await productsSub;
    await infoSub;

    await store.dispatch(storeApi.endpoints.payTransaction.initiate({ id: 10, card }));
    await new Promise((r) => setTimeout(r, 0));

    expect(calls.find((c) => c.path === '/api/transactions/10/pay')?.body).toEqual({ card });
    expect(calls.filter((c) => c.path === '/api/products')).toHaveLength(2);
    expect(calls.filter((c) => c.path === '/api/delivery-info')).toHaveLength(2);
    productsSub.unsubscribe();
    infoSub.unsubscribe();
  });
});
