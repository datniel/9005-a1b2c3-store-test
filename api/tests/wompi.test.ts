import crypto from 'crypto';
import { wompiConfig } from '../src/config';
import { processPayment, WompiPaymentInput } from '../src/services/wompi';

const input: WompiPaymentInput = {
  reference: 'TX-1',
  amountInCents: 1_000_000,
  customerEmail: 'a@b.co',
  card: { number: '4242424242424242', holder: 'Test', expiry: '12/29', cvc: '123' },
};

function jsonResponse(body: unknown, ok = true, statusText = 'OK') {
  return { ok, statusText, json: async () => body } as unknown as Response;
}

describe('processPayment', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    // Skip the real delays (simulator wait and status polling)
    jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => {
      fn();
      return 0;
    }) as unknown as typeof setTimeout);
    // Never hit the network, regardless of the keys configured in .env
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new Error('Unexpected network call in tests'));
    wompiConfig.publicKey = '';
    wompiConfig.integritySecret = '';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    wompiConfig.publicKey = '';
    wompiConfig.integritySecret = '';
  });

  describe('simulator (no Wompi keys)', () => {
    it('approves a valid card', async () => {
      const result = await processPayment(input);
      expect(result.status).toBe('APPROVED');
      expect(result.statusMessage).toBeNull();
      expect(result.wompiTransactionId).toMatch(/^sim-/);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('declines the 4111 test card', async () => {
      const result = await processPayment({
        ...input,
        card: { ...input.card, number: '4111111111111111' },
      });
      expect(result.status).toBe('DECLINED');
      expect(result.statusMessage).toBeTruthy();
    });
  });

  describe('Wompi sandbox', () => {
    beforeEach(() => {
      wompiConfig.publicKey = 'pub_test_key';
      wompiConfig.integritySecret = 'integrity';
    });

    it('runs acceptance → token → transaction → polling', async () => {
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse({ data: { presigned_acceptance: { acceptance_token: 'acc-tok' } } })
        )
        .mockResolvedValueOnce(jsonResponse({ data: { id: 'card-tok' } }))
        .mockResolvedValueOnce(jsonResponse({ data: { id: 'w-1', status: 'PENDING' } }))
        .mockResolvedValueOnce(jsonResponse({ data: { id: 'w-1', status: 'PENDING' } }))
        .mockResolvedValueOnce(
          jsonResponse({ data: { id: 'w-1', status: 'APPROVED', status_message: null } })
        );

      const result = await processPayment(input);

      expect(result).toEqual({ wompiTransactionId: 'w-1', status: 'APPROVED', statusMessage: null });
      expect(fetchMock).toHaveBeenCalledTimes(5);

      const [merchantUrl] = fetchMock.mock.calls[0];
      expect(merchantUrl).toContain('/merchants/pub_test_key');

      const tokenBody = JSON.parse(fetchMock.mock.calls[1][1].body);
      expect(tokenBody).toMatchObject({ number: input.card.number, exp_month: '12', exp_year: '29' });

      const txInit = fetchMock.mock.calls[2][1];
      expect(txInit.headers.Authorization).toBe('Bearer pub_test_key');
      const txBody = JSON.parse(txInit.body);
      const expectedSignature = crypto
        .createHash('sha256')
        .update('TX-11000000COPintegrity')
        .digest('hex');
      expect(txBody).toMatchObject({
        acceptance_token: 'acc-tok',
        amount_in_cents: 1_000_000,
        currency: 'COP',
        reference: 'TX-1',
        signature: expectedSignature,
        payment_method: { type: 'CARD', token: 'card-tok', installments: 1 },
      });
    });

    it('returns a final status immediately without polling', async () => {
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse({ data: { presigned_acceptance: { acceptance_token: 'acc' } } })
        )
        .mockResolvedValueOnce(jsonResponse({ data: { id: 'tok' } }))
        .mockResolvedValueOnce(
          jsonResponse({ data: { id: 'w-2', status: 'DECLINED', status_message: 'Fondos insuficientes' } })
        );

      const result = await processPayment(input);
      expect(result).toEqual({
        wompiTransactionId: 'w-2',
        status: 'DECLINED',
        statusMessage: 'Fondos insuficientes',
      });
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('throws with the Wompi reason when a request fails', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: { reason: 'invalid key' } }, false, 'Unauthorized')
      );
      await expect(processPayment(input)).rejects.toThrow(/invalid key/);
    });

    it('falls back to the status text when the error body is not JSON', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        statusText: 'Bad Gateway',
        json: async () => {
          throw new Error('not json');
        },
      } as unknown as Response);
      await expect(processPayment(input)).rejects.toThrow(/Bad Gateway/);
    });
  });
});
