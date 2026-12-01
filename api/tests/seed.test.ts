import { Product } from '../src/models/Product';
import { seedIfEmpty } from '../src/seed';

describe('seedIfEmpty', () => {
  beforeEach(() => jest.spyOn(console, 'log').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('creates the 3 products on an empty database', async () => {
    jest.spyOn(Product, 'findOne').mockResolvedValue(null);
    const create = jest.spyOn(Product, 'create').mockResolvedValue({} as never);

    await seedIfEmpty();

    expect(create).toHaveBeenCalledTimes(3);
    const names = create.mock.calls.map(([values]) => (values as { name: string }).name);
    expect(names).toEqual([
      'Nova Wireless Headphones',
      'Nova Smart Watch',
      'Nova Mechanical Keyboard',
    ]);
    for (const [values] of create.mock.calls) {
      expect(values).not.toHaveProperty('legacyName');
      expect(values).toMatchObject({ nameEn: expect.any(String), descriptionEn: expect.any(String) });
    }
  });

  it('renames products that still use the legacy brand, keeping stock and price', async () => {
    const legacy = { name: 'Wompi Smart Watch', nameEn: null, descriptionEn: null, update: jest.fn() };
    jest.spyOn(Product, 'findOne').mockImplementation((async (opts: { where: { name: string[] } }) =>
      opts.where.name.includes('Wompi Smart Watch') ? legacy : { nameEn: 'x', descriptionEn: 'y' }) as never);
    const create = jest.spyOn(Product, 'create');

    await seedIfEmpty();

    expect(create).not.toHaveBeenCalled();
    expect(legacy.update).toHaveBeenCalledWith({
      name: 'Nova Smart Watch',
      nameEn: 'Nova Smart Watch',
      description: expect.any(String),
      descriptionEn: expect.any(String),
    });
    const updated = legacy.update.mock.calls[0][0];
    expect(updated).not.toHaveProperty('stock');
    expect(updated).not.toHaveProperty('price');
  });

  it('backfills missing English translations without overwriting existing ones', async () => {
    const product = {
      name: 'Nova Wireless Headphones',
      nameEn: 'Custom EN name',
      descriptionEn: null,
      update: jest.fn(),
    };
    const complete = { name: 'x', nameEn: 'x', descriptionEn: 'y', update: jest.fn() };
    jest
      .spyOn(Product, 'findOne')
      .mockResolvedValueOnce(product as never)
      .mockResolvedValue(complete as never);

    await seedIfEmpty();

    expect(product.update).toHaveBeenCalledWith({
      nameEn: 'Custom EN name',
      descriptionEn: expect.stringContaining('wireless headphones'),
    });
    expect(complete.update).not.toHaveBeenCalled();
  });

  it('fills nameEn when it is missing', async () => {
    const product = { name: 'Nova Wireless Headphones', nameEn: null, descriptionEn: 'd', update: jest.fn() };
    const complete = { name: 'x', nameEn: 'x', descriptionEn: 'y', update: jest.fn() };
    jest
      .spyOn(Product, 'findOne')
      .mockResolvedValueOnce(product as never)
      .mockResolvedValue(complete as never);

    await seedIfEmpty();

    expect(product.update).toHaveBeenCalledWith({
      nameEn: 'Nova Wireless Headphones',
      descriptionEn: 'd',
    });
  });
});
