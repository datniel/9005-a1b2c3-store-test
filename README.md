# Wompi Technical Test — Product Checkout

Tienda de prueba con productos que se pueden comprar con tarjeta de crédito (VISA / MasterCard) a través de Wompi.

## 🌐 Demo desplegada en AWS

La aplicación está publicada en un servidor de **AWS** con Docker Compose, detrás de Nginx con HTTPS (certificados de Let's Encrypt / certbot):

| Qué | URL |
| --- | --- |
| **Tienda (web)** | https://test-nova-store.datniel.com |
| **API** | https://api-test-nova.datniel.com/api |
| Health check de la API | https://api-test-nova.datniel.com/api/health |
| Productos (JSON) | https://api-test-nova.datniel.com/api/products |

Los pagos usan el **sandbox de Wompi**: prueba con `4242 4242 4242 4242` (aprobada) o `4111 1111 1111 1111` (rechazada). Ver [Tarjetas de prueba](#tarjetas-de-prueba) y la guía de despliegue en [docs/DEPLOY.md](docs/DEPLOY.md).

## Stack

- **Frontend** (`web/`): React 18 + TypeScript + Vite + **Redux Toolkit (RTK Query)** + React Router
- **API** (`api/`): Express + TypeScript + Sequelize
- **Base de datos**: PostgreSQL local (`wompi_test`)

## Estructura

```
docker-compose.yml       # Despliegue: web (Nginx) + api + PostgreSQL
.env.example             # Variables de docker compose
docs/DEPLOY.md           # Guía de despliegue en servidor
api/
  Dockerfile              # Imagen de la API (build TS → node dist)
  database/
    schema.sql            # Script DDL para crear la base de datos manualmente
    seed.sql              # Datos de prueba (los 3 productos)
  src/
    index.ts              # Bootstrap: inicializa la BD y levanta el servidor
    app.ts                # App de Express (rutas), sin conexión ni listen
    database.ts           # Estrategia de esquema (DB_SYNC) y seed (DB_SEED) al arrancar
    config.ts             # Variables de entorno: BD, tarifas y Wompi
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
  Dockerfile              # Imagen de la app (build Vite → Nginx)
  nginx.conf              # SPA + proxy /api → api:3001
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

   # Esquema y datos al arrancar (ver "Base de datos")
   DB_SYNC=safe        # none | safe | alter
   DB_SEED=true        # true | false

   BASE_FEE=5000
   DELIVERY_FEE=12000

   # Wompi sandbox — si se dejan vacías se usa el simulador local
   WOMPI_API_URL=https://sandbox.wompi.co/v1
   WOMPI_PUBLIC_KEY=
   WOMPI_INTEGRITY_SECRET=
   ```

   Las llaves `pub_test_…` corresponden a `https://sandbox.wompi.co/v1`.

## Base de datos

### Actualización del modelo de datos al arrancar (`DB_SYNC`)

La API decide qué hacer con el esquema según `DB_SYNC`:

| Valor            | Qué hace al arrancar | Cuándo usarlo |
| ---------------- | -------------------- | ------------- |
| `safe` (defecto) | Crea las tablas que **no existan** (`sequelize.sync()`). Nunca modifica tablas existentes ni borra datos. | Uso normal: la primera ejecución crea todo y las siguientes no tocan el esquema. |
| `alter`          | **Actualiza** las tablas existentes para que coincidan con los modelos (`sequelize.sync({ alter: true })`): agrega/modifica columnas. | Solo en desarrollo, después de cambiar un modelo. Desactívalo luego: en cada arranque Sequelize vuelve a crear los índices `UNIQUE` y se van duplicando. |
| `none`           | No toca el esquema; solo se conecta. | Base de datos creada a mano con `database/schema.sql`, o administrada por un DBA / migraciones. |

Un valor distinto a estos tres detiene el arranque con un error explícito. `npm run seed` respeta el mismo `DB_SYNC`.

### Datos de prueba (`DB_SEED`)

- `DB_SEED=true` (defecto): al arrancar inserta los 3 productos de prueba **solo si no existen** (por nombre). Nunca modifica el stock ni el precio de productos existentes; solo completa traducciones vacías y renombra los productos de la marca anterior.
- `DB_SEED=false`: no inserta ni modifica productos (útil si el catálogo se administra aparte).
- `npm run seed` ejecuta el seed manualmente, independiente de `DB_SEED`.

### Montar la base de datos manualmente (scripts SQL)

En `api/database/` están los scripts para PostgreSQL 12+, equivalentes a lo que crean los modelos de Sequelize (mismos tipos, nombres de constraints y llaves foráneas):

| Script       | Contenido |
| ------------ | --------- |
| `schema.sql` | Tipos enum (`enum_transactions_status`, `enum_deliveries_status`) y tablas `products`, `transactions`, `deliveries`, `delivery_infos` con sus PK, `UNIQUE` y FK. |
| `seed.sql`   | Los 3 productos de prueba (español + inglés). |

Ambos son **idempotentes**: se pueden ejecutar varias veces sin error y nunca borran ni modifican datos existentes.

```bash
psql -U postgres -c "CREATE DATABASE wompi_test;"
psql -U postgres -d wompi_test -f api/database/schema.sql
psql -U postgres -d wompi_test -f api/database/seed.sql     # opcional
```

Luego arranca la API con `DB_SYNC=none` (y `DB_SEED=false` si no quieres que toque los productos).

## Ejecución

```bash
# Terminal 1 — API (con DB_SYNC=safe y DB_SEED=true crea tablas y productos automáticamente)
cd api && npm install && npm run dev     # http://localhost:3001

# Terminal 2 — Frontend
cd web && npm install && npm run dev     # http://localhost:5173
```

## Despliegue con Docker Compose

> 📘 **Guía paso a paso para publicar en el servidor** (dominios, contraseña de la BD, Nginx con HTTPS, backups y actualizaciones): [docs/DEPLOY.md](docs/DEPLOY.md)

`docker-compose.yml` levanta todo en un servidor con Docker:

| Servicio | Imagen | Rol | Publicado en el servidor |
| -------- | ------ | --- | ------------------------ |
| `web`    | `web/Dockerfile` → Nginx 1.27 | Sirve la app (build de Vite). Rutas SPA (`/productos/:id`) resueltas a `index.html`; también reenvía `/api` a la API. | `WEB_BIND` (`127.0.0.1:8080`) |
| `api`    | `api/Dockerfile` → Node 22 | API compilada (`node dist/index.js`), solo dependencias de producción, usuario sin privilegios. | `API_BIND` (`127.0.0.1:3001`) |
| `db`     | `postgres:16-alpine` | Base de datos con volumen persistente `pgdata`. | No (solo red interna) |

```bash
cp .env.example .env && chmod 600 .env   # POSTGRES_PASSWORD, dominios y llaves de Wompi
docker compose up -d --build
```

- **Solo localhost**: los puertos se publican en `127.0.0.1`, así que solo el Nginx del servidor (con HTTPS) llega a ellos.
- **Base de datos**: en el primer arranque (volumen vacío) PostgreSQL crea el usuario y la base con `POSTGRES_*` y ejecuta `api/database/schema.sql` + `seed.sql`. Por eso la API corre con `DB_SYNC=none` y `DB_SEED=false`. `POSTGRES_PASSWORD` es obligatoria y **solo se aplica al crear el volumen**.
- **Orden de arranque**: `db` (healthcheck `pg_isready`) → `api` (healthcheck `/api/health`) → `web`.
- **URL de la API en el frontend** (`PUBLIC_API_URL`): se incrusta al compilar la imagen `web` (por ejemplo `https://api-test-nova.datniel.com/api`). Con `/api` la tienda usa su propio dominio y el proxy interno.
- **CORS** (`CORS_ORIGIN`): orígenes que pueden llamar a la API desde el navegador, separados por coma (por ejemplo `https://test-nova-store.datniel.com`). Vacío = cualquier origen (desarrollo).

Comandos útiles:

```bash
docker compose logs -f api                 # logs de la API
docker compose exec db psql -U nova -d nova_store
docker compose up -d --build api web       # redeploy de código (la BD no se toca)
docker compose down                        # detener (los datos quedan en el volumen)
docker compose down -v                     # ⚠️ detener y BORRAR la base de datos
```

## Tests unitarios (Jest)

Ambos proyectos usan **Jest + ts-jest** con un umbral mínimo de cobertura del **80 %** (statements, branches, functions y lines); `npm run test:coverage` falla si no se alcanza.

```bash
cd api && npm test            # o npm run test:coverage
cd web && npm test            # o npm run test:coverage
```

| Proyecto | Herramientas | Tests | Cobertura (stmts / branches / funcs / lines) |
| -------- | ------------ | ----- | -------------------------------------------- |
| `api/`   | Jest, ts-jest, Supertest | 90 | 97 % / 94 % / 87 % / 98 % |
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

La variable `baseUrl` apunta a `http://localhost:3001`; para probar la API desplegada en AWS cámbiala a `https://api-test-nova.datniel.com`. `transactionId` se guarda sola al crear una transacción.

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
