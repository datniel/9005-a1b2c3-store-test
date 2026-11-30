import dotenv from 'dotenv';

dotenv.config();

/** Fees applied to every purchase (COP). */
export const fees = {
  /** Base fee always added to the purchase. */
  baseFee: Number(process.env.BASE_FEE) || 5000,
  /** Flat delivery fee. */
  deliveryFee: Number(process.env.DELIVERY_FEE) || 12000,
};

/**
 * Wompi sandbox configuration. When the keys are not set, payments are
 * resolved by a local simulator that follows the Wompi sandbox test-card rules.
 */
export const wompiConfig = {
  apiUrl: process.env.WOMPI_API_URL || 'https://api-sandbox.co.uat.wompi.dev/v1',
  publicKey: process.env.WOMPI_PUBLIC_KEY || '',
  integritySecret: process.env.WOMPI_INTEGRITY_SECRET || '',
  get enabled() {
    return Boolean(this.publicKey && this.integritySecret);
  },
};
