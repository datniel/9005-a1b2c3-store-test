-- =============================================================================
-- Nova Store — demo data (run after schema.sql)
--
--   psql -U postgres -d wompi_test -f database/seed.sql
--
-- Same products as src/seed.ts. Idempotent: inserts only the products whose
-- name does not exist yet; existing stock and prices are never changed.
-- =============================================================================

BEGIN;

INSERT INTO products (name, description, "nameEn", "descriptionEn", price, stock, "imageUrl", "createdAt", "updatedAt")
SELECT v.name, v.description, v.name, v."descriptionEn", v.price, v.stock, v."imageUrl", NOW(), NOW()
FROM (
  VALUES
    (
      'Nova Wireless Headphones',
      'Audífonos inalámbricos de prueba con cancelación activa de ruido, 30 horas de batería, Bluetooth 5.3 y estuche de carga rápida.',
      'Test wireless headphones with active noise cancellation, 30-hour battery, Bluetooth 5.3 and a fast-charging case.',
      349900.00, 10,
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80'
    ),
    (
      'Nova Smart Watch',
      'Reloj inteligente con pantalla AMOLED de 1.4", monitor de ritmo cardíaco, GPS integrado, resistencia al agua 5 ATM y hasta 7 días de batería.',
      'Smart watch with a 1.4" AMOLED display, heart-rate monitor, built-in GPS, 5 ATM water resistance and up to 7 days of battery life.',
      459900.00, 8,
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80'
    ),
    (
      'Nova Mechanical Keyboard',
      'Teclado mecánico compacto 75% con switches hot-swap, retroiluminación RGB, conexión USB-C y Bluetooth multidispositivo.',
      'Compact 75% mechanical keyboard with hot-swappable switches, RGB backlighting, USB-C and multi-device Bluetooth.',
      289900.00, 15,
      'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=600&q=80'
    )
) AS v(name, description, "descriptionEn", price, stock, "imageUrl")
WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.name = v.name)
ORDER BY v.name = 'Nova Wireless Headphones' DESC, v.name = 'Nova Smart Watch' DESC;

COMMIT;
