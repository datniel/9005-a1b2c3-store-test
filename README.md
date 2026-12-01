# Wompi Technical Test — Product Checkout

Tienda de prueba con productos que se pueden comprar con tarjeta de crédito (VISA / MasterCard) a través de Wompi.

## Stack

- **Frontend** (`web/`): React 18 + TypeScript + Vite + **Redux Toolkit (RTK Query)** + React Router
- **API** (`api/`): Express + TypeScript + Sequelize
- **Base de datos**: PostgreSQL local (`wompi_test`)

## Estructura

```
api/
  src/
    index.ts              # Bootstrap: conexión, sync de tablas, seed y servidor
    config.ts             # Tarifas (base y envío) y configuración de Wompi
    db.ts                 # Instancia de Sequelize (config vía .env)
    seed.ts               # Seed de los 3 productos (inserta los que falten)
    cardUtils.ts          # Validación Luhn, detección de marca, expiración
    services/
      wompi.ts            # Pago con Wompi sandbox (o simulador si no hay llaves)
    models/
      Product.ts          # Producto: nombre, descripción, precio, stock, imagen
      Transaction.ts      # Transacción: número, estado, montos, tarjeta (últimos 4), envío
      Delivery.ts         # Producto asignado al cliente para entrega (pago aprobado)
      DeliveryInfo.ts     # Información de envío guardada (reutilizable y editable)
    routes/
      products.ts         # GET /api/products, GET /api/products/:id
      transactions.ts     # Crear transacción PENDING, pagar con Wompi, consultar
      deliveryInfo.ts     # GET/PUT /api/delivery-info
web/
  src/
    App.tsx               # Layout + rutas
    pages/
      ProductDetailPage.tsx  # Detalle del producto + flujo de pago
      MoreProductsPage.tsx   # Página con los otros 2 productos (clic → detalle)
    components/
      PaymentModal.tsx    # Modal: tarjeta + datos de envío, validación en vivo
      SummaryBackdrop.tsx # Backdrop con resumen (producto, tarifa base, envío), pago y resultado
      CheckoutSteps.tsx   # Indicador de pasos del checkout
      CardLogos.tsx       # Logos SVG VISA / MasterCard con detección de marca
    store/
      api.ts              # RTK Query: productos, tarifas, info de envío, transacciones
```

## Configuración

1. Crear la base de datos (una sola vez): `CREATE DATABASE wompi_test;`
2. Configurar `api/.env` (ver `api/.env.example`):

   ```
   PORT=3001
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=wompi_test
   DB_USER=postgres
   DB_PASSWORD=your_password_here

   BASE_FEE=5000
   DELIVERY_FEE=12000

   # Wompi sandbox — si se dejan vacías se usa el simulador local
   WOMPI_API_URL=https://api-sandbox.co.uat.wompi.dev/v1
   WOMPI_PUBLIC_KEY=
   WOMPI_INTEGRITY_SECRET=
   ```

## Ejecución

```bash
# Terminal 1 — API (crea tablas y productos de prueba automáticamente)
cd api && npm install && npm run dev     # http://localhost:3001

# Terminal 2 — Frontend
cd web && npm install && npm run dev     # http://localhost:5173
```

## Tests unitarios (Jest)

Ambos proyectos usan **Jest + ts-jest** con un umbral mínimo de cobertura del **80 %** (statements, branches, functions y lines); `npm run test:coverage` falla si no se alcanza.

```bash
cd api && npm test            # o npm run test:coverage
cd web && npm test            # o npm run test:coverage
```

| Proyecto | Herramientas | Tests | Cobertura (stmts / branches / funcs / lines) |
| -------- | ------------ | ----- | -------------------------------------------- |
| `api/`   | Jest, ts-jest, Supertest | 66 | 96 % / 94 % / 83 % / 97 % |
| `web/`   | Jest, ts-jest, jsdom, Testing Library | 73 | 99 % / 98 % / 98 % / 99 % |

- **API** (`api/tests/`): las rutas se prueban con Supertest sobre `src/app.ts` (sin `listen` ni conexión a la BD); los modelos de Sequelize y el servicio de Wompi se mockean, así que no requieren PostgreSQL ni red.
- **Web** (`web/tests/`): componentes, páginas, i18n y RTK Query con un backend simulado (`tests/setup/testUtils.tsx`), incluido el flujo completo: modal → resumen → pago → resultado → regreso al producto con el stock actualizado.

## Páginas

| Ruta              | Contenido                                                      |
| ----------------- | -------------------------------------------------------------- |
| `/`               | Producto destacado (detalle + compra)                          |
| `/productos`      | Más productos: los otros 2 productos; clic en uno → su detalle |
| `/productos/:id`  | Detalle de cualquier producto (+ compra)                       |

## Idiomas (español / inglés)

La tienda está disponible en **español** e **inglés**. El selector **ES / EN** del encabezado cambia el idioma al instante y lo recuerda en `localStorage` (la primera vez se usa el idioma del navegador).

- Textos de la interfaz: `web/src/i18n/translations.ts` (un diccionario por idioma, tipado para que no falten claves).
- Contexto y helpers: `web/src/i18n/index.tsx` (`useI18n()` → `t`, `formatMoney`, `productText`).
- Productos: columnas `nameEn` / `descriptionEn` en `products`; si están vacías se muestra el texto en español. El seed las completa en bases existentes.
- Los montos se muestran en COP con el formato de cada idioma (`es-CO` / `en-US`).

## Flujo de compra

1. El detalle muestra nombre, descripción, precio y unidades disponibles.
2. **"Pagar con tarjeta de crédito"** abre un modal con los datos de la tarjeta (detección de logo VISA / MasterCard, Luhn, vencimiento, CVC) y los datos de envío (precargados si ya existen).
3. **Resumen en un backdrop**: monto del producto, **tarifa base** (siempre), **tarifa de envío** y total, con el botón de pago.
4. Al pagar:
   1. `POST /api/transactions` crea la transacción en **PENDING** y devuelve el número de transacción.
   2. `POST /api/transactions/:id/pay` llama a **Wompi** (acceptance token → token de tarjeta → transacción → consulta de estado).
   3. Con el resultado, el backend **actualiza la transacción**, **asigna el producto** al cliente (`deliveries`) y **descuenta el stock**, todo en una transacción de BD con lock de fila.
5. Se muestra el **resultado** (aprobado / rechazado) y en 6 s se **redirige a la página del producto** con el stock actualizado (RTK Query invalida el tag `Product`).

Los datos de la tarjeta nunca se guardan: solo marca y últimos 4 dígitos.

## Tarjetas de prueba

| Marca      | Número              | Resultado                       |
| ---------- | ------------------- | ------------------------------- |
| VISA       | 4242 4242 4242 4242 | Aprobada                        |
| MasterCard | 5555 5555 5555 4444 | Aprobada (simulador)            |
| VISA       | 4111 1111 1111 1111 | Rechazada (DECLINED)            |
| Amex       | 3782 822463 10005   | Inválida (marca no soportada)   |
| Cualquiera | 4111 1111 1111 1112 | Inválida (Luhn)                 |

## API

### Postman

Colección con todos los endpoints (incluye ejemplos de error y tests):

- **Colección pública:** https://www.postman.com/datniel-7611726/9005-a1b2c3-store-test/collection/60663588-c9fc055d-54be-4a1e-ba7d-fa370b69ac85
- **Archivo local:** [`postman/Nova-Store-API.postman_collection.json`](postman/Nova-Store-API.postman_collection.json) — impórtalo en Postman (*Import → File*).

La variable `baseUrl` apunta a `http://localhost:3001` y `transactionId` se guarda sola al crear una transacción.

### Endpoints

| Método | Ruta                          | Descripción                                           |
| ------ | ----------------------------- | ----------------------------------------------------- |
| GET    | `/api/health`                 | Health check                                          |
| GET    | `/api/products`               | Lista de productos                                    |
| GET    | `/api/products/:id`           | Detalle de producto                                   |
| GET    | `/api/fees`                   | Tarifa base y tarifa de envío                         |
| POST   | `/api/transactions`           | Crea una transacción PENDING                          |
| POST   | `/api/transactions/:id/pay`   | Paga con Wompi, actualiza estado, entrega y stock     |
| GET    | `/api/transactions/:id`       | Consulta una transacción                              |
| GET    | `/api/delivery-info`          | Última información de envío guardada                  |
| PUT    | `/api/delivery-info`          | Guarda/actualiza la información de envío              |
