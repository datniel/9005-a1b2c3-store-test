import crypto from 'crypto';
import { wompiConfig } from '../config';

export interface CardInput {
  number: string;
  holder: string;
  expiry: string; // MM/YY
  cvc: string;
}

export interface WompiPaymentInput {
  reference: string;
  amountInCents: number;
  customerEmail: string;
  card: CardInput;
}

export interface WompiPaymentResult {
  wompiTransactionId: string;
  status: 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR' | 'PENDING';
  statusMessage: string | null;
}

const FINAL_STATUSES = ['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'];

async function wompiRequest<T>(path: string, init: RequestInit & { key?: string } = {}): Promise<T> {
  const { key, ...rest } = init;
  const response = await fetch(`${wompiConfig.apiUrl}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
  });
  const json: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = json?.error?.reason || json?.error?.messages || response.statusText;
    throw new Error(`Wompi ${path} failed: ${JSON.stringify(reason)}`);
  }
  return json as T;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Real Wompi sandbox flow: acceptance token → card token → transaction → poll status. */
async function payWithWompi(input: WompiPaymentInput): Promise<WompiPaymentResult> {
  const merchant = await wompiRequest<any>(`/merchants/${wompiConfig.publicKey}`);
  const acceptanceToken: string = merchant.data.presigned_acceptance.acceptance_token;

  const [expMonth, expYear] = input.card.expiry.split('/');
  const token = await wompiRequest<any>('/tokens/cards', {
    method: 'POST',
    key: wompiConfig.publicKey,
    body: JSON.stringify({
      number: input.card.number,
      cvc: input.card.cvc,
      exp_month: expMonth,
      exp_year: expYear,
      card_holder: input.card.holder,
    }),
  });

  const signature = crypto
    .createHash('sha256')
    .update(`${input.reference}${input.amountInCents}COP${wompiConfig.integritySecret}`)
    .digest('hex');

  const created = await wompiRequest<any>('/transactions', {
    method: 'POST',
    key: wompiConfig.publicKey,
    body: JSON.stringify({
      acceptance_token: acceptanceToken,
      amount_in_cents: input.amountInCents,
      currency: 'COP',
      signature,
      customer_email: input.customerEmail,
      reference: input.reference,
      payment_method: { type: 'CARD', token: token.data.id, installments: 1 },
    }),
  });

  const wompiTransactionId: string = created.data.id;
  let status: string = created.data.status;
  let statusMessage: string | null = created.data.status_message ?? null;

  // Card transactions are resolved asynchronously: poll until a final status
  for (let attempt = 0; attempt < 15 && !FINAL_STATUSES.includes(status); attempt++) {
    await sleep(2000);
    const current = await wompiRequest<any>(`/transactions/${wompiTransactionId}`, {
      key: wompiConfig.publicKey,
    });
    status = current.data.status;
    statusMessage = current.data.status_message ?? null;
  }

  return { wompiTransactionId, status: status as WompiPaymentResult['status'], statusMessage };
}

/**
 * Local simulator used when Wompi keys are not configured.
 * Mirrors the sandbox test cards: 4111 1111 1111 1111 is declined, any other valid card is approved.
 */
async function simulatePayment(input: WompiPaymentInput): Promise<WompiPaymentResult> {
  await sleep(1500);
  const declined = input.card.number === '4111111111111111';
  return {
    wompiTransactionId: `sim-${crypto.randomUUID()}`,
    status: declined ? 'DECLINED' : 'APPROVED',
    statusMessage: declined ? 'Transacción rechazada por el banco emisor (simulado)' : null,
  };
}

export async function processPayment(input: WompiPaymentInput): Promise<WompiPaymentResult> {
  return wompiConfig.enabled ? payWithWompi(input) : simulatePayment(input);
}
