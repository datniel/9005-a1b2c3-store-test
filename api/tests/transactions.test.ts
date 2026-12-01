import request from 'supertest';
import { app } from '../src/app';
import { sequelize } from '../src/db';
import { fees } from '../src/config';
import { Product } from '../src/models/Product';
import { Transaction } from '../src/models/Transaction';
import { Delivery } from '../src/models/Delivery';
import { DeliveryInfo } from '../src/models/DeliveryInfo';
import { processPayment } from '../src/services/wompi';

jest.mock('../src/services/wompi', () => ({ processPayment: jest.fn() }));
const processPaymentMock = processPayment as jest.MockedFunction<typeof processPayment>;

const card = { number: '4242 4242 4242 4242', holder: ' Ana Pérez ', expiry: '12/30', cvc: '123' };
const createBody = {
  productId: 2,
  quantity: 2,
  card,
  customer: { email: 'Ana@Mail.com' },
  delivery: { address: 'Calle 1 # 2-3', city: 'Bogotá', phone: '3001234567' },
};

function fakeProduct(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 2,
    name: 'Nova Smart Watch',
    price: 100000,
    stock: 5,
    save: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function fakeTransaction(overrides: Partial<Record<string, unknown>> = {}) {
  const tx: Record<string, unknown> = {
    id: 10,
    reference: 'TX-1-ABC',
    status: 'PENDING',
    statusMessage: null,
    productId: 2,
    quantity: 2,
    productAmount: 200000,
    baseFee: fees.baseFee,
    deliveryFee: fees.deliveryFee,
    total: 200000 + fees.baseFee + fees.deliveryFee,
    cardBrand: 'VISA',
    cardLastFour: '4242',
    cardHolder: 'Ana Pérez',
    customerEmail: 'ana@mail.com',
    deliveryAddress: 'Calle 1 # 2-3',
    deliveryCity: 'Bogotá',
    deliveryPhone: '3001234567',
    wompiTransactionId: null,
    createdAt: new Date('2026-11-30T00:00:00Z'),
    updatedAt: new Date('2026-11-30T00:00:00Z'),
    reload: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  tx.update = jest.fn(async (values: Record<string, unknown>) => Object.assign(tx, values));
  return tx;
}

const fakeT = { LOCK: { UPDATE: 'UPDATE' } };

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest
    .spyOn(sequelize, 'transaction')
    .mockImplementation((async (cb: (t: unknown) => unknown) => cb(fakeT)) as never);
});

afterEach(() => jest.restoreAllMocks());

describe('POST /api/transactions', () => {
  it('validates the whole payload', async () => {
    const res = await request(app).post('/api/transactions').send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        'productId is required',
        'quantity must be at least 1',
        'Invalid card number',
        'Card holder is required',
        'Invalid or expired card (MM/YY)',
        'Invalid CVC',
        'Valid email is required',
      ])
    );
  });

  it('rejects unsupported card brands', async () => {
    const res = await request(app)
      .post('/api/transactions')
      .send({ ...createBody, card: { ...card, number: '378282246310005' } });
    expect(res.status).toBe(400);
    expect(res.body.details).toContain('Only VISA and MasterCard are accepted');
  });

  it('rejects non-integer quantities', async () => {
    const res = await request(app).post('/api/transactions').send({ ...createBody, quantity: 1.5 });
    expect(res.status).toBe(400);
    expect(res.body.details).toContain('quantity must be at least 1');
  });

  it('returns 404 when the product does not exist', async () => {
    jest.spyOn(Product, 'findByPk').mockResolvedValue(null);
    const res = await request(app).post('/api/transactions').send(createBody);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Product not found');
  });

  it('returns 409 when there is not enough stock', async () => {
    jest.spyOn(Product, 'findByPk').mockResolvedValue(fakeProduct({ stock: 1 }) as never);
    const res = await request(app).post('/api/transactions').send(createBody);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/Insufficient stock/);
  });

  it('creates a PENDING transaction with product amount, base fee and delivery fee', async () => {
    jest.spyOn(Product, 'findByPk').mockResolvedValue(fakeProduct() as never);
    const create = jest
      .spyOn(Transaction, 'create')
      .mockImplementation((async (values: Record<string, unknown>) =>
        fakeTransaction(values)) as never);

    const res = await request(app).post('/api/transactions').send(createBody);

    expect(res.status).toBe(201);
    const values = create.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(values).toMatchObject({
      status: 'PENDING',
      productId: 2,
      quantity: 2,
      productAmount: 200000,
      baseFee: fees.baseFee,
      deliveryFee: fees.deliveryFee,
      total: 200000 + fees.baseFee + fees.deliveryFee,
      cardBrand: 'VISA',
      cardLastFour: '4242',
      cardHolder: 'Ana Pérez',
      customerEmail: 'ana@mail.com',
    });
    expect(values.reference).toMatch(/^TX-\d+-[0-9A-F]{6}$/);
    // Full card data is never stored or returned
    expect(JSON.stringify(values)).not.toContain('4242424242424242');
    expect(res.body).not.toHaveProperty('cardHolder');
    expect(res.body.status).toBe('PENDING');
  });

  it('returns 500 on unexpected errors', async () => {
    jest.spyOn(Product, 'findByPk').mockRejectedValue(new Error('db down'));
    const res = await request(app).post('/api/transactions').send(createBody);
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal server error');
  });
});

describe('POST /api/transactions/:id/pay', () => {
  const pay = (id = 10, body: unknown = { card }) =>
    request(app).post(`/api/transactions/${id}/pay`).send(body as object);

  function setup(opts: { tx?: Record<string, unknown>; product?: unknown } = {}) {
    const tx = fakeTransaction(opts.tx);
    const product = opts.product === undefined ? fakeProduct() : opts.product;
    jest.spyOn(Transaction, 'findByPk').mockResolvedValue(tx as never);
    jest.spyOn(Product, 'findByPk').mockResolvedValue(product as never);
    const deliveryCreate = jest.spyOn(Delivery, 'create').mockResolvedValue({} as never);
    jest.spyOn(DeliveryInfo, 'findOne').mockResolvedValue(null);
    const infoCreate = jest.spyOn(DeliveryInfo, 'create').mockResolvedValue({} as never);
    return { tx, product: product as ReturnType<typeof fakeProduct>, deliveryCreate, infoCreate };
  }

  it('returns 404 for an unknown transaction', async () => {
    jest.spyOn(Transaction, 'findByPk').mockResolvedValue(null);
    const res = await pay(99);
    expect(res.status).toBe(404);
  });

  it('returns 409 if the transaction is not PENDING', async () => {
    setup({ tx: { status: 'APPROVED' } });
    const res = await pay();
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Transaction already APPROVED');
  });

  it('validates the card', async () => {
    setup();
    const res = await pay(10, {});
    expect(res.status).toBe(400);
    expect(res.body.details).toContain('Invalid card number');
  });

  it('rejects a card different from the one in the transaction', async () => {
    setup();
    const res = await pay(10, { card: { ...card, number: '5555555555554444' } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Card does not match the transaction');
  });

  it('APPROVED: updates the transaction, assigns the delivery and decrements stock', async () => {
    const { tx, product, deliveryCreate, infoCreate } = setup();
    processPaymentMock.mockResolvedValue({
      wompiTransactionId: 'w-1',
      status: 'APPROVED',
      statusMessage: null,
    });

    const res = await pay();

    expect(res.status).toBe(200);
    expect(processPaymentMock).toHaveBeenCalledWith({
      reference: 'TX-1-ABC',
      amountInCents: Math.round((tx.total as number) * 100),
      customerEmail: 'ana@mail.com',
      card: { number: '4242424242424242', holder: 'Ana Pérez', expiry: '12/30', cvc: '123' },
    });
    expect(product.stock).toBe(3);
    expect(product.save).toHaveBeenCalled();
    expect(deliveryCreate).toHaveBeenCalledWith(
      expect.objectContaining({ transactionId: 10, productId: 2, quantity: 2 }),
      { transaction: fakeT }
    );
    expect(tx.update).toHaveBeenCalledWith(
      { status: 'APPROVED', statusMessage: null, wompiTransactionId: 'w-1' },
      { transaction: fakeT }
    );
    expect(infoCreate).toHaveBeenCalled(); // delivery info saved for next purchase
    expect(res.body.transaction.status).toBe('APPROVED');
    expect(res.body.product).toEqual({ id: 2, stock: 3 });
  });

  it('APPROVED: still responds if saving the delivery info fails', async () => {
    setup();
    jest.spyOn(DeliveryInfo, 'findOne').mockRejectedValue(new Error('db'));
    processPaymentMock.mockResolvedValue({
      wompiTransactionId: 'w-1',
      status: 'APPROVED',
      statusMessage: null,
    });
    const res = await pay();
    expect(res.status).toBe(200);
    expect(console.error).toHaveBeenCalledWith('Could not save delivery info:', expect.any(Error));
  });

  it('DECLINED: keeps stock and does not assign a delivery', async () => {
    const { product, deliveryCreate, infoCreate } = setup();
    processPaymentMock.mockResolvedValue({
      wompiTransactionId: 'w-2',
      status: 'DECLINED',
      statusMessage: 'Fondos insuficientes',
    });

    const res = await pay();

    expect(res.status).toBe(200);
    expect(res.body.transaction).toMatchObject({
      status: 'DECLINED',
      statusMessage: 'Fondos insuficientes',
    });
    expect(product.stock).toBe(5);
    expect(product.save).not.toHaveBeenCalled();
    expect(deliveryCreate).not.toHaveBeenCalled();
    expect(infoCreate).not.toHaveBeenCalled();
  });

  it('marks the transaction as ERROR when Wompi fails', async () => {
    const { tx } = setup();
    processPaymentMock.mockRejectedValue(new Error('network'));
    const res = await pay();
    expect(res.status).toBe(200);
    expect(tx.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'ERROR', wompiTransactionId: null }),
      { transaction: fakeT }
    );
    expect(res.body.transaction.status).toBe('ERROR');
  });

  it('marks the transaction as ERROR when Wompi is still PENDING', async () => {
    setup();
    processPaymentMock.mockResolvedValue({
      wompiTransactionId: 'w-3',
      status: 'PENDING',
      statusMessage: null,
    });
    const res = await pay();
    expect(res.body.transaction.status).toBe('ERROR');
    expect(res.body.transaction.statusMessage).toMatch(/pendiente/);
  });

  it('marks ERROR if the stock ran out before the approval was recorded', async () => {
    const { product, deliveryCreate } = setup({ product: fakeProduct({ stock: 1 }) });
    processPaymentMock.mockResolvedValue({
      wompiTransactionId: 'w-4',
      status: 'APPROVED',
      statusMessage: null,
    });
    const res = await pay();
    expect(res.body.transaction.status).toBe('ERROR');
    expect(res.body.transaction.statusMessage).toMatch(/reembolso/);
    expect(product.stock).toBe(1);
    expect(deliveryCreate).not.toHaveBeenCalled();
  });

  it('returns 409 if another request processed it concurrently', async () => {
    const { tx } = setup();
    (tx.reload as jest.Mock).mockImplementation(async () => {
      tx.status = 'APPROVED';
    });
    processPaymentMock.mockResolvedValue({
      wompiTransactionId: 'w-5',
      status: 'APPROVED',
      statusMessage: null,
    });
    const res = await pay();
    expect(res.status).toBe(409);
  });

  it('returns 404 if the product was removed', async () => {
    setup({ product: null });
    processPaymentMock.mockResolvedValue({
      wompiTransactionId: 'w-6',
      status: 'APPROVED',
      statusMessage: null,
    });
    const res = await pay();
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Product not found');
  });
});

describe('GET /api/transactions/:id', () => {
  it('returns the serialized transaction', async () => {
    jest.spyOn(Transaction, 'findByPk').mockResolvedValue(fakeTransaction() as never);
    const res = await request(app).get('/api/transactions/10');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 10, reference: 'TX-1-ABC', status: 'PENDING' });
    expect(res.body).not.toHaveProperty('deliveryPhone');
  });

  it('returns 404 when missing', async () => {
    jest.spyOn(Transaction, 'findByPk').mockResolvedValue(null);
    const res = await request(app).get('/api/transactions/1');
    expect(res.status).toBe(404);
  });

  it('returns 500 on DB error', async () => {
    jest.spyOn(Transaction, 'findByPk').mockRejectedValue(new Error('db'));
    const res = await request(app).get('/api/transactions/1');
    expect(res.status).toBe(500);
  });
});
