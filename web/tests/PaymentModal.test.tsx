import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaymentModal } from '../src/components/PaymentModal';
import type { CheckoutData } from '../src/types';
import { defaultRoutes, mockApi, products, renderWithProviders } from './setup/testUtils';

const product = products[1];

const validData: CheckoutData = {
  card: { number: '5555555555554444', holder: 'Ana Pérez', expiry: '12/30', cvc: '123' },
  delivery: { email: 'ana@mail.com', address: 'Calle 1 # 2-3', city: 'Bogotá', phone: '3001234567' },
};

function renderModal(
  props: Partial<React.ComponentProps<typeof PaymentModal>> = {},
  opts: { lang?: 'es' | 'en' } = {}
) {
  const onClose = jest.fn();
  const onContinue = jest.fn();
  renderWithProviders(
    <PaymentModal
      product={product}
      quantity={2}
      initialData={null}
      onClose={onClose}
      onContinue={onContinue}
      {...props}
    />,
    opts
  );
  return { onClose, onContinue, user: userEvent.setup() };
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
  await user.type(screen.getByLabelText('Titular de la tarjeta'), '  Ana Pérez ');
  await user.type(screen.getByLabelText('Vencimiento'), '1230');
  await user.type(screen.getByLabelText('CVC'), '12a3');
  await user.type(screen.getByLabelText('Email'), 'ana@mail.com');
  await user.type(screen.getByLabelText('Dirección'), 'Calle 1 # 2-3');
  await user.type(screen.getByLabelText('Ciudad'), 'Bogotá');
  await user.type(screen.getByLabelText('Teléfono'), '3001234567');
}

describe('PaymentModal', () => {
  beforeEach(() => mockApi(defaultRoutes()));

  it('shows the product, quantity and step 1', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: 'Pago con tarjeta de crédito' })).toBeInTheDocument();
    expect(screen.getByText('Nova Smart Watch')).toBeInTheDocument();
    expect(screen.getByText(/^2 ×/)).toBeInTheDocument();
    expect(screen.getByText('Tarjeta y envío').closest('li')).toHaveAttribute('aria-current', 'step');
  });

  it('shows every validation error when submitting an empty form', async () => {
    const { user, onContinue } = renderModal();
    await user.click(screen.getByRole('button', { name: /Continuar al resumen/ }));
    for (const msg of [
      'Número de tarjeta inválido',
      'Nombre del titular requerido',
      'Fecha inválida (MM/YY)',
      'CVC inválido',
      'Email inválido',
      'Dirección requerida',
      'Ciudad requerida',
      'Teléfono inválido',
    ]) {
      expect(screen.getByText(msg)).toBeInTheDocument();
    }
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('shows a field error only after leaving the field', async () => {
    const { user } = renderModal();
    const holder = screen.getByLabelText('Titular de la tarjeta');
    await user.click(holder);
    expect(screen.queryByText('Nombre del titular requerido')).not.toBeInTheDocument();
    await user.tab();
    expect(screen.getByText('Nombre del titular requerido')).toBeInTheDocument();
    expect(holder.closest('.field')).toHaveClass('has-error');
  });

  it('rejects valid but unsupported card brands (Amex)', async () => {
    const { user } = renderModal();
    await user.type(screen.getByLabelText('Número de tarjeta'), '378282246310005');
    await user.tab();
    expect(screen.getByText('Solo se aceptan VISA y MasterCard')).toBeInTheDocument();
  });

  it('formats the card number and highlights the detected brand', async () => {
    const { user } = renderModal();
    const input = screen.getByLabelText('Número de tarjeta');
    await user.type(input, '4242424242424242');
    expect(input).toHaveValue('4242 4242 4242 4242');
    expect(screen.getByRole('img', { name: 'VISA' })).toHaveClass('active');
    expect(screen.getByRole('img', { name: 'MasterCard' })).toHaveClass('dimmed');
  });

  it('submits trimmed card and delivery data', async () => {
    const { user, onContinue } = renderModal();
    await fillValidForm(user);
    expect(screen.getByLabelText('Vencimiento')).toHaveValue('12/30');
    expect(screen.getByLabelText('CVC')).toHaveValue('123');
    await user.click(screen.getByRole('button', { name: /Continuar al resumen/ }));
    expect(onContinue).toHaveBeenCalledWith({
      card: { number: '4242424242424242', holder: 'Ana Pérez', expiry: '12/30', cvc: '123' },
      delivery: { email: 'ana@mail.com', address: 'Calle 1 # 2-3', city: 'Bogotá', phone: '3001234567' },
    });
  });

  it('pre-fills saved delivery info, which stays editable', async () => {
    mockApi(
      defaultRoutes({
        'GET /api/delivery-info': {
          body: { id: 1, email: 'saved@mail.com', address: 'Cra 7', city: 'Cali', phone: '3110000000' },
        },
      })
    );
    const { user } = renderModal();
    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveValue('saved@mail.com'));
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Cali');
    expect(screen.getByText(/Cargamos tus datos de envío guardados/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Ciudad'));
    await user.type(screen.getByLabelText('Ciudad'), 'Medellín');
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Medellín');
  });

  it('restores previously entered data when coming back from the summary', () => {
    mockApi(
      defaultRoutes({
        'GET /api/delivery-info': {
          body: { id: 1, email: 'other@mail.com', address: 'x', city: 'y', phone: '3110000000' },
        },
      })
    );
    renderModal({ initialData: validData });
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('5555 5555 5555 4444');
    expect(screen.getByLabelText('Email')).toHaveValue('ana@mail.com');
    expect(screen.queryByText(/Cargamos tus datos/)).not.toBeInTheDocument();
  });

  it('closes with the × button and the backdrop, but not when clicking inside', async () => {
    const { user, onClose } = renderModal();
    await user.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(document.querySelector('.modal-backdrop')!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders in English', async () => {
    const { user } = renderModal({}, { lang: 'en' });
    expect(screen.getByRole('dialog', { name: 'Credit card payment' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continue to summary/ }));
    expect(screen.getByText('Invalid card number')).toBeInTheDocument();
  });
});
