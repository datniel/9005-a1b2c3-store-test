import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SummaryBackdrop } from '../src/components/SummaryBackdrop';
import type { CheckoutData, Transaction } from '../src/types';
import {
  defaultRoutes,
  makeTransaction,
  mockApi,
  products,
  renderWithProviders,
  type Routes,
} from './setup/testUtils';

const product = products[1]; // 459.900
const data: CheckoutData = {
  card: { number: '4242424242424242', holder: 'Ana Pérez', expiry: '12/30', cvc: '123' },
  delivery: { email: 'ana@mail.com', address: 'Calle 1 # 2-3', city: 'Bogotá', phone: '3001234567' },
};

function payRoutes(result: Partial<Transaction>, stock = 6, extra: Routes = {}): Routes {
  return defaultRoutes({
    'POST /api/transactions': { status: 201, body: makeTransaction() },
    'POST /api/transactions/10/pay': {
      body: { transaction: makeTransaction(result), product: { id: 2, stock } },
    },
    ...extra,
  });
}

function renderSheet(
  props: Partial<React.ComponentProps<typeof SummaryBackdrop>> = {},
  opts: { lang?: 'es' | 'en'; quantity?: number } = {}
) {
  const handlers = { onEdit: jest.fn(), onClose: jest.fn(), onFinish: jest.fn() };
  renderWithProviders(
    <SummaryBackdrop product={product} quantity={opts.quantity ?? 1} data={data} {...handlers} {...props} />,
    { lang: opts.lang }
  );
  return handlers;
}

// Waits until fees are loaded (the button shows the amount)
const payButton = () => screen.findByRole('button', { name: /^Pagar\s\$/ });
const text = (el: HTMLElement) => el.textContent!.replace(/\s/g, ' ');

describe('SummaryBackdrop — summary', () => {
  it('shows product amount, base fee, delivery fee and total', async () => {
    mockApi(defaultRoutes());
    renderSheet({}, { quantity: 2 });
    const pay = await payButton();
    const lines = screen.getByText('Producto').closest('dl')!;
    expect(text(lines)).toMatch(/Producto\$ 919\.800/);
    expect(text(lines)).toMatch(/Tarifa base\$ 5\.000/);
    expect(text(lines)).toMatch(/Envío\$ 12\.000/);
    expect(text(lines)).toMatch(/Total a pagar\$ 936\.800/);
    expect(text(pay)).toBe('Pagar $ 936.800');
    expect(screen.getByText('2 unidades', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Calle 1 # 2-3, Bogotá')).toBeInTheDocument();
    expect(screen.getByText(/•••• 4242/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'VISA' })).toBeInTheDocument();
    expect(screen.getByText('Resumen').closest('li')).toHaveAttribute('aria-current', 'step');
  });

  it('shows the MasterCard logo for MasterCard numbers', async () => {
    mockApi(defaultRoutes());
    renderSheet({ data: { ...data, card: { ...data.card, number: '5555555555554444' } } });
    await payButton();
    expect(screen.getByRole('img', { name: 'MasterCard' })).toBeInTheDocument();
  });

  it('disables payment if fees cannot be loaded', async () => {
    mockApi(defaultRoutes({ 'GET /api/fees': { status: 500, body: {} } }));
    renderSheet();
    expect(await screen.findByText('No se pudieron cargar las tarifas.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Pagar/ })).toBeDisabled();
  });

  it('edit and close buttons call their handlers; backdrop closes', async () => {
    mockApi(defaultRoutes());
    const user = userEvent.setup();
    const h = renderSheet();
    await payButton();
    await user.click(screen.getByRole('button', { name: /Editar datos/ }));
    expect(h.onEdit).toHaveBeenCalled();
    await user.click(screen.getByRole('dialog'));
    expect(h.onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    await user.click(document.querySelector('.sheet-backdrop')!);
    expect(h.onClose).toHaveBeenCalledTimes(2);
  });
});

describe('SummaryBackdrop — payment', () => {
  it('creates a PENDING transaction, pays it and shows the approved result', async () => {
    const { calls } = mockApi(payRoutes({ status: 'APPROVED' }, 6));
    const user = userEvent.setup();
    const h = renderSheet();

    await user.click(await payButton());

    expect(await screen.findByText('¡Pago aprobado!')).toBeInTheDocument();
    const post = calls.filter((c) => c.method === 'POST');
    expect(post.map((c) => c.path)).toEqual(['/api/transactions', '/api/transactions/10/pay']);
    expect(post[0].body).toEqual({
      productId: 2,
      quantity: 1,
      card: data.card,
      customer: { email: 'ana@mail.com' },
      delivery: { address: 'Calle 1 # 2-3', city: 'Bogotá', phone: '3001234567' },
    });
    expect(post[1].body).toEqual({ card: data.card });

    expect(screen.getByRole('heading', { name: 'Resultado del pago' })).toBeInTheDocument();
    expect(screen.getByText('TX-123-ABCDEF')).toBeInTheDocument();
    expect(screen.getByText('APPROVED')).toHaveClass('badge-ok');
    expect(screen.getByText(/asignado para envío a Calle 1 # 2-3, Bogotá/)).toBeInTheDocument();
    expect(screen.getByText('Stock actualizado: 6 unidades disponibles')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();

    // Backdrop clicks are ignored on the result screen
    await user.click(document.querySelector('.sheet-backdrop')!);
    expect(h.onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Volver al producto/ }));
    expect(h.onFinish).toHaveBeenCalledWith(expect.objectContaining({ status: 'APPROVED' }));
  });

  it('shows progress while creating and paying', async () => {
    let releasePay!: () => void;
    const payGate = new Promise<void>((r) => (releasePay = r));
    mockApi(payRoutes({ status: 'APPROVED' }));
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (req: Request) => {
      if (req.url.endsWith('/pay')) await payGate;
      return realFetch(req);
    }) as typeof fetch;

    const user = userEvent.setup();
    renderSheet();
    await user.click(await payButton());

    expect(await screen.findByText('Procesando pago con Wompi · TX-123-ABCDEF')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Procesando…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Editar datos/ })).toBeDisabled();
    releasePay();
    expect(await screen.findByText('¡Pago aprobado!')).toBeInTheDocument();
  });

  it.each([
    ['DECLINED', 'Pago rechazado', /banco emisor rechazó/],
    ['VOIDED', 'Pago anulado', /fue anulada/],
    ['ERROR', 'Error en el pago', /será reembolsado/],
    ['PENDING', 'Pago pendiente', /pendiente de confirmación/],
  ] as const)('shows the %s result', async (status, title, message) => {
    mockApi(payRoutes({ status }, 7));
    const user = userEvent.setup();
    renderSheet();
    await user.click(await payButton());
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByText(status)).toHaveClass('badge-fail');
  });

  it('treats unknown statuses as errors', async () => {
    mockApi(payRoutes({ status: 'WEIRD' as Transaction['status'] }));
    const user = userEvent.setup();
    renderSheet();
    await user.click(await payButton());
    expect(await screen.findByText('Error en el pago')).toBeInTheDocument();
  });

  it('redirects automatically after the countdown', async () => {
    mockApi(payRoutes({ status: 'APPROVED' }));
    const user = userEvent.setup();
    const h = renderSheet();
    await user.click(await payButton());
    expect(await screen.findByRole('button', { name: 'Volver al producto (6s)' })).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Volver al producto (5s)' }, { timeout: 2000 })
    ).toBeInTheDocument();
    expect(h.onFinish).not.toHaveBeenCalled();

    // Real-time countdown (6s): no click needed, it redirects on its own
    await waitFor(
      () =>
        expect(h.onFinish).toHaveBeenCalledWith(
          expect.objectContaining({ reference: 'TX-123-ABCDEF' })
        ),
      { timeout: 7000 }
    );
  }, 15000);

  it.each([
    [400, {}, 'Algunos datos no son válidos'],
    [404, {}, 'ya no existe'],
    [409, { error: 'Insufficient stock: only 0 unit(s) available' }, 'No hay stock suficiente'],
    [409, { error: 'Transaction already APPROVED' }, 'ya fue procesada'],
    [500, {}, 'No se pudo completar el pago'],
  ])('maps HTTP %i errors to a translated message', async (status, body, message) => {
    mockApi(payRoutes({}, 0, { 'POST /api/transactions': { status, body } }));
    const user = userEvent.setup();
    renderSheet();
    await user.click(await payButton());
    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
    // Back to the summary so the customer can retry
    expect(screen.getByRole('button', { name: /^Pagar/ })).toBeEnabled();
  });

  it('shows a generic message on network errors', async () => {
    mockApi(payRoutes({}));
    globalThis.fetch = jest.fn().mockImplementation(async (req: Request) => {
      if (req.method === 'POST') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(req.url.endsWith('/fees') ? { baseFee: 5000, deliveryFee: 12000 } : null), {
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;
    const user = userEvent.setup();
    renderSheet();
    await user.click(await payButton());
    expect(await screen.findByText(/No se pudo completar el pago/)).toBeInTheDocument();
  });

  it('renders the flow in English', async () => {
    mockApi(payRoutes({ status: 'DECLINED' }, 7));
    const user = userEvent.setup();
    renderSheet({}, { lang: 'en' });
    const pay = await screen.findByRole('button', { name: /^Pay/ });
    expect(screen.getByText('Base fee')).toBeInTheDocument();
    await user.click(pay);
    expect(await screen.findByText('Payment declined')).toBeInTheDocument();
    expect(screen.getByText('Stock updated: 7 units available')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back to product/ })).toBeInTheDocument();
  });
});
