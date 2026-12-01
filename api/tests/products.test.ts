import request from 'supertest';
import { app } from '../src/app';
import { Product } from '../src/models/Product';

const product = { id: 1, name: 'Nova Smart Watch', price: 459900, stock: 7 };

describe('app basics', () => {
  it('GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /api/fees', async () => {
    const res = await request(app).get('/api/fees');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ baseFee: expect.any(Number), deliveryFee: expect.any(Number) });
  });
});

describe('products routes', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('GET /api/products lists products ordered by id', async () => {
    const findAll = jest.spyOn(Product, 'findAll').mockResolvedValue([product] as never);
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([product]);
    expect(findAll).toHaveBeenCalledWith({ order: [['id', 'ASC']] });
  });

  it('GET /api/products returns 500 on DB error', async () => {
    jest.spyOn(Product, 'findAll').mockRejectedValue(new Error('db down'));
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal server error');
  });

  it('GET /api/products/:id returns the product', async () => {
    jest.spyOn(Product, 'findByPk').mockResolvedValue(product as never);
    const res = await request(app).get('/api/products/1');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(product);
  });

  it('GET /api/products/:id returns 404 when missing', async () => {
    jest.spyOn(Product, 'findByPk').mockResolvedValue(null);
    const res = await request(app).get('/api/products/99');
    expect(res.status).toBe(404);
  });

  it('GET /api/products/:id returns 500 on DB error', async () => {
    jest.spyOn(Product, 'findByPk').mockRejectedValue(new Error('db down'));
    const res = await request(app).get('/api/products/1');
    expect(res.status).toBe(500);
  });
});
