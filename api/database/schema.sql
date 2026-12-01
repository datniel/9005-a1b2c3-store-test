-- =============================================================================
-- Nova Store — database schema (PostgreSQL 12+)
--
-- Equivalent to what Sequelize creates from the models in api/src/models.
-- Use it to set up the database manually and run the API with DB_SYNC=none.
-- Idempotent: it can be run more than once (it never drops or modifies data).
--
--   psql -U postgres -c "CREATE DATABASE wompi_test;"
--   psql -U postgres -d wompi_test -f database/schema.sql
--   psql -U postgres -d wompi_test -f database/seed.sql      (optional demo data)
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_transactions_status') THEN
    CREATE TYPE enum_transactions_status AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_deliveries_status') THEN
    CREATE TYPE enum_deliveries_status AS ENUM ('ASSIGNED', 'SHIPPED', 'DELIVERED');
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- products: catalog with stock (name/description in Spanish + English)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(255)   NOT NULL,
  description     TEXT           NOT NULL,
  "nameEn"        VARCHAR(255),
  "descriptionEn" TEXT,
  price           NUMERIC(12, 2) NOT NULL,
  stock           INTEGER        NOT NULL DEFAULT 0,
  "imageUrl"      VARCHAR(255),
  "createdAt"     TIMESTAMPTZ    NOT NULL,
  "updatedAt"     TIMESTAMPTZ    NOT NULL
);

-- ---------------------------------------------------------------------------
-- transactions: one per payment attempt. Created as PENDING, then updated with
-- the Wompi result. Only the card brand and last 4 digits are stored.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id                   SERIAL PRIMARY KEY,
  reference            VARCHAR(255)   NOT NULL,
  status               enum_transactions_status NOT NULL DEFAULT 'PENDING',
  "statusMessage"      VARCHAR(255),
  "productId"          INTEGER        NOT NULL,
  quantity             INTEGER        NOT NULL,
  "productAmount"      NUMERIC(12, 2) NOT NULL,
  "baseFee"            NUMERIC(12, 2) NOT NULL,
  "deliveryFee"        NUMERIC(12, 2) NOT NULL,
  total                NUMERIC(12, 2) NOT NULL,
  "cardBrand"          VARCHAR(255)   NOT NULL,
  "cardLastFour"       VARCHAR(4)     NOT NULL,
  "cardHolder"         VARCHAR(255)   NOT NULL,
  "customerEmail"      VARCHAR(255)   NOT NULL,
  "deliveryAddress"    VARCHAR(255)   NOT NULL,
  "deliveryCity"       VARCHAR(255)   NOT NULL,
  "deliveryPhone"      VARCHAR(255)   NOT NULL,
  "wompiTransactionId" VARCHAR(255),
  "createdAt"          TIMESTAMPTZ    NOT NULL,
  "updatedAt"          TIMESTAMPTZ    NOT NULL,
  CONSTRAINT transactions_reference_key UNIQUE (reference),
  CONSTRAINT "transactions_productId_fkey" FOREIGN KEY ("productId")
    REFERENCES products (id) ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- deliveries: product units assigned to the customer after an APPROVED payment
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS deliveries (
  id              SERIAL PRIMARY KEY,
  "transactionId" INTEGER      NOT NULL,
  "productId"     INTEGER      NOT NULL,
  quantity        INTEGER      NOT NULL,
  "customerEmail" VARCHAR(255) NOT NULL,
  address         VARCHAR(255) NOT NULL,
  city            VARCHAR(255) NOT NULL,
  phone           VARCHAR(255) NOT NULL,
  status          enum_deliveries_status NOT NULL DEFAULT 'ASSIGNED',
  "createdAt"     TIMESTAMPTZ  NOT NULL,
  "updatedAt"     TIMESTAMPTZ  NOT NULL,
  CONSTRAINT "deliveries_transactionId_key" UNIQUE ("transactionId"),
  CONSTRAINT "deliveries_transactionId_fkey" FOREIGN KEY ("transactionId")
    REFERENCES transactions (id) ON UPDATE CASCADE,
  CONSTRAINT "deliveries_productId_fkey" FOREIGN KEY ("productId")
    REFERENCES products (id) ON UPDATE CASCADE
);

-- ---------------------------------------------------------------------------
-- delivery_infos: last delivery data per email, used to pre-fill the checkout
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS delivery_infos (
  id          SERIAL PRIMARY KEY,
  email       VARCHAR(255) NOT NULL,
  address     VARCHAR(255) NOT NULL,
  city        VARCHAR(255) NOT NULL,
  phone       VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMPTZ  NOT NULL,
  "updatedAt" TIMESTAMPTZ  NOT NULL,
  CONSTRAINT delivery_infos_email_key UNIQUE (email)
);

COMMIT;
