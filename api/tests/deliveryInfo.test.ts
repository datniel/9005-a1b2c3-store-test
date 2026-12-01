import request from 'supertest';
import { app } from '../src/app';
import { DeliveryInfo } from '../src/models/DeliveryInfo';
import { upsertDeliveryInfo, validateDeliveryInfo } from '../src/routes/deliveryInfo';

const valid = {
  email: '  Ana@Mail.com ',
  address: ' Calle 1 # 2-3 ',
  city: ' Bogotá ',
  phone: ' 300 123 4567 ',
};
const normalized = {
  email: 'ana@mail.com',
  address: 'Calle 1 # 2-3',
  city: 'Bogotá',
  phone: '300 123 4567',
};

describe('validateDeliveryInfo', () => {
  it('returns no errors for valid data', () => {
    expect(validateDeliveryInfo(normalized)).toEqual([]);
  });

  it('reports every missing or invalid field', () => {
    expect(validateDeliveryInfo({})).toHaveLength(4);
    expect(
      validateDeliveryInfo({ email: 'bad', address: ' ', city: ' ', phone: 'abc' })
    ).toEqual([
      'Valid email is required',
      'Address is required',
      'City is required',
      'Valid phone is required',
    ]);
  });
});

describe('upsertDeliveryInfo', () => {
  afterEach(() => jest.restoreAllMocks());

  it('updates the existing record for the same email', async () => {
    const existing = { update: jest.fn().mockResolvedValue('updated') };
    jest.spyOn(DeliveryInfo, 'findOne').mockResolvedValue(existing as never);
    const create = jest.spyOn(DeliveryInfo, 'create');

    await expect(upsertDeliveryInfo(valid)).resolves.toBe('updated');
    expect(DeliveryInfo.findOne).toHaveBeenCalledWith({ where: { email: 'ana@mail.com' } });
    expect(existing.update).toHaveBeenCalledWith(normalized);
    expect(create).not.toHaveBeenCalled();
  });

  it('creates a new record when none exists', async () => {
    jest.spyOn(DeliveryInfo, 'findOne').mockResolvedValue(null);
    const create = jest.spyOn(DeliveryInfo, 'create').mockResolvedValue('created' as never);

    await expect(upsertDeliveryInfo(valid)).resolves.toBe('created');
    expect(create).toHaveBeenCalledWith(normalized);
  });
});

describe('delivery-info routes', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('GET returns the most recent info', async () => {
    jest.spyOn(DeliveryInfo, 'findOne').mockResolvedValue({ id: 1, ...normalized } as never);
    const res = await request(app).get('/api/delivery-info');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 1, ...normalized });
    expect(DeliveryInfo.findOne).toHaveBeenCalledWith({ order: [['updatedAt', 'DESC']] });
  });

  it('GET returns 500 on DB error', async () => {
    jest.spyOn(DeliveryInfo, 'findOne').mockRejectedValue(new Error('db'));
    const res = await request(app).get('/api/delivery-info');
    expect(res.status).toBe(500);
  });

  it('PUT validates the payload', async () => {
    const res = await request(app).put('/api/delivery-info').send({ email: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.details).toContain('Valid email is required');
  });

  it('PUT handles an empty body', async () => {
    const res = await request(app).put('/api/delivery-info');
    expect(res.status).toBe(400);
  });

  it('PUT saves valid info', async () => {
    jest.spyOn(DeliveryInfo, 'findOne').mockResolvedValue(null);
    jest.spyOn(DeliveryInfo, 'create').mockResolvedValue({ id: 2, ...normalized } as never);
    const res = await request(app).put('/api/delivery-info').send({ ...valid, email: 'Ana@Mail.com' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 2, ...normalized });
  });

  it('PUT returns 500 on DB error', async () => {
    jest.spyOn(DeliveryInfo, 'findOne').mockRejectedValue(new Error('db'));
    const res = await request(app).put('/api/delivery-info').send({ ...valid, email: 'Ana@Mail.com' });
    expect(res.status).toBe(500);
  });
});
