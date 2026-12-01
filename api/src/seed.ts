import { Product } from './models/Product';

const SEED_PRODUCTS = [
  {
    name: 'Nova Wireless Headphones',
    legacyName: 'Wompi Wireless Headphones',
    description:
      'Audífonos inalámbricos de prueba con cancelación activa de ruido, 30 horas de batería, Bluetooth 5.3 y estuche de carga rápida..',
    descriptionEn:
      'Test wireless headphones with active noise cancellation, 30-hour battery, Bluetooth 5.3 and a fast-charging case..',
    price: 349900,
    stock: 10,
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80',
  },
  {
    name: 'Nova Smart Watch',
    legacyName: 'Wompi Smart Watch',
    description:
      'Reloj inteligente con pantalla AMOLED de 1.4", monitor de ritmo cardíaco, GPS integrado, resistencia al agua 5 ATM y hasta 7 días de batería.',
    descriptionEn:
      'Smart watch with a 1.4" AMOLED display, heart-rate monitor, built-in GPS, 5 ATM water resistance and up to 7 days of battery life.',
    price: 459900,
    stock: 8,
    imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80',
  },
  {
    name: 'Nova Mechanical Keyboard',
    legacyName: 'Wompi Mechanical Keyboard',
    description:
      'Teclado mecánico compacto 75% con switches hot-swap, retroiluminación RGB, conexión USB-C y Bluetooth multidispositivo.',
    descriptionEn:
      'Compact 75% mechanical keyboard with hot-swappable switches, RGB backlighting, USB-C and multi-device Bluetooth.',
    price: 289900,
    stock: 15,
    imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=600&q=80',
  },
];

/**
 * Inserts missing seed products (matched by current or legacy name), renames
 * products still using the old brand, and backfills English translations.
 * Stock and price of existing products are never touched.
 */
export async function seedIfEmpty(): Promise<void> {
  for (const { legacyName, ...data } of SEED_PRODUCTS) {
    const product = await Product.findOne({
      where: { name: [data.name, legacyName] },
      order: [['id', 'ASC']],
    });

    if (!product) {
      await Product.create({ ...data, nameEn: data.name });
      console.log(`✔ Seeded product: ${data.name}`);
      continue;
    }

    if (product.name === legacyName) {
      await product.update({
        name: data.name,
        nameEn: data.name,
        description: data.description,
        descriptionEn: data.descriptionEn,
      });
      console.log(`✔ Renamed product: ${legacyName} → ${data.name}`);
    } else if (!product.nameEn || !product.descriptionEn) {
      // Backfill English translations on products created before i18n
      await product.update({
        nameEn: product.nameEn || data.name,
        descriptionEn: product.descriptionEn || data.descriptionEn,
      });
    }
  }
}

// Allow running directly: npm run seed
if (require.main === module) {
  // Applies the DB_SYNC strategy, then seeds (regardless of DB_SEED: running it is explicit)
  Promise.all([import('./db'), import('./database')]).then(async ([{ sequelize }, { syncSchema }]) => {
    await syncSchema();
    await seedIfEmpty();
    await sequelize.close();
    console.log('✔ Seed completed');
  });
}
