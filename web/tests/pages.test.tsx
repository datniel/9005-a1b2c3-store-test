import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';
import MoreProductsPage from '../src/pages/MoreProductsPage';
import {
  defaultRoutes,
  makeTransaction,
  mockApi,
  products,
  renderWithProviders,
  type Routes,
} from './setup/testUtils';

describe('MoreProductsPage', () => {
  it('lists the other products (without the featured one)', async () => {
    mockApi(defaultRoutes());
    renderWithProviders(<MoreProductsPage />, { route: '/productos' });
    expect(await screen.findByRole('heading', { name: 'Más productos' })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Nova Smart Watch')).toBeInTheDocument();
    expect(within(items[0]).getByText('7 disp.')).toBeInTheDocument();
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/productos/2');
    // Out of stock + no image
    expect(within(items[1]).getByText('Agotado')).toBeInTheDocument();
    expect(within(items[1]).getByText('Sin stock')).toBeInTheDocument();
    expect(screen.queryByText('Nova Wireless Headphones')).not.toBeInTheDocument();
  });

  it('shows a loading state, then an empty message', async () => {
    mockApi(defaultRoutes({ 'GET /api/products': { body: [products[0]] } }));
    renderWithProviders(<MoreProductsPage />);
    expect(screen.getByText('Cargando productos…')).toBeInTheDocument();
    expect(await screen.findByText('No hay más productos por ahora.')).toBeInTheDocument();
  });

  it('shows an error and retries', async () => {
    let fail = true;
    mockApi(
      defaultRoutes({
        'GET /api/products': () => (fail ? { status: 500, body: {} } : { body: products }),
      })
    );
    const user = userEvent.setup();
    renderWithProviders(<MoreProductsPage />);
    expect(await screen.findByText('No se pudieron cargar los productos')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Nova Smart Watch')).toBeInTheDocument();
  });

  it('uses English texts and translated product descriptions', async () => {
    mockApi(defaultRoutes());
    renderWithProviders(<MoreProductsPage />, { lang: 'en' });
    expect(await screen.findByRole('heading', { name: 'More products' })).toBeInTheDocument();
    expect(screen.getByText('Smart watch')).toBeInTheDocument();
    expect(screen.getByText('Teclado mecánico')).toBeInTheDocument(); // fallback
    expect(screen.getByText('7 avail.')).toBeInTheDocument();
  });
});

describe('App navigation', () => {
  it('shows the featured product on /', async () => {
    mockApi(defaultRoutes());
    renderWithProviders(<App />);
    expect(screen.getByText('Cargando producto…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Nova Wireless Headphones' })).toBeInTheDocument();
    expect(screen.getByText('Producto destacado')).toBeInTheDocument();
    expect(screen.getByText('4 unidades disponibles')).toHaveClass('stock-pill');
    expect(screen.getByRole('link', { name: 'Destacado' })).toHaveClass('active');
    expect(screen.queryByRole('navigation', { name: 'Ruta' })).not.toBeInTheDocument();
  });

  it('navigates from "Más productos" to a product detail', async () => {
    mockApi(defaultRoutes());
    const user = userEvent.setup();
    renderWithProviders(<App />);
    await user.click(await screen.findByRole('link', { name: 'Ver más productos →' }));
    await user.click(await screen.findByRole('link', { name: /Nova Smart Watch/ }));

    expect(await screen.findByRole('heading', { name: 'Nova Smart Watch' })).toBeInTheDocument();
    const breadcrumb = screen.getByRole('navigation', { name: 'Ruta' });
    expect(within(breadcrumb).getByRole('link', { name: 'Más productos' })).toHaveAttribute(
      'href',
      '/productos'
    );
    expect(screen.queryByText('Producto destacado')).not.toBeInTheDocument();
  });

  it('disables payment for out-of-stock products', async () => {
    mockApi(defaultRoutes());
    renderWithProviders(<App />, { route: '/productos/3' });
    expect(await screen.findByText('Agotado', { selector: '.stock-pill' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pagar con tarjeta/ })).toBeDisabled();
    expect(screen.queryByLabelText('Cantidad')).not.toBeInTheDocument();
  });

  it('marks low stock and limits the quantity selector to the stock', async () => {
    mockApi(defaultRoutes({ 'GET /api/products/2': { body: { ...products[1], stock: 3 } } }));
    renderWithProviders(<App />, { route: '/productos/2' });
    await screen.findByText('3 unidades disponibles');
    expect(document.querySelector('.stock-pill')).toHaveClass('low');
    expect(screen.getAllByRole('option')).toHaveLength(3);
  });

  it('shows "not found" for unknown products and routes', async () => {
    mockApi(defaultRoutes());
    renderWithProviders(<App />, { route: '/productos/99' });
    expect(await screen.findByText('No se pudo cargar el producto')).toBeInTheDocument();

    mockApi(defaultRoutes({ 'GET /api/products/99': { body: null } }));
    renderWithProviders(<App />, { route: '/no-existe' });
    expect(screen.getByText('Página no encontrada')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute('href', '/');
  });

  it('retries after a product load error', async () => {
    let fail = true;
    mockApi(
      defaultRoutes({
        'GET /api/products/2': () => (fail ? { status: 500, body: {} } : { body: products[1] }),
      })
    );
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/productos/2' });
    expect(await screen.findByText('No se pudo cargar el producto')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Nova Smart Watch' })).toBeInTheDocument();
  });

  it('shows "not found" when the featured list is empty', async () => {
    mockApi(defaultRoutes({ 'GET /api/products': { body: [] } }));
    renderWithProviders(<App />);
    expect(await screen.findByText('Producto no encontrado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('switches the whole store between Spanish and English', async () => {
    mockApi(defaultRoutes());
    const user = userEvent.setup();
    renderWithProviders(<App />);
    await screen.findByRole('button', { name: /Pagar con tarjeta de crédito/ });

    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByRole('button', { name: /Pay with credit card/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Featured' })).toBeInTheDocument();
    expect(screen.getByText('Wireless headphones')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('store.lang')).toBe('en');

    await user.click(screen.getByRole('button', { name: 'ES' }));
    expect(screen.getByText('Audífonos inalámbricos')).toBeInTheDocument();
  });

  it('shows the transaction banner from navigation state and dismisses it', async () => {
    mockApi(defaultRoutes());
    const user = userEvent.setup();
    renderWithProviders(<App />, {
      route: {
        pathname: '/productos/2',
        state: { lastTransaction: makeTransaction({ status: 'DECLINED' }) },
      },
    });
    const banner = await screen.findByRole('status');
    expect(banner).toHaveClass('banner-fail');
    expect(within(banner).getByText(/Pago no aprobado/)).toBeInTheDocument();
    await user.click(within(banner).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('ignores a banner for a different product', async () => {
    mockApi(defaultRoutes());
    renderWithProviders(<App />, {
      route: { pathname: '/productos/2', state: { lastTransaction: makeTransaction({ productId: 1 }) } },
    });
    await screen.findByRole('heading', { name: 'Nova Smart Watch' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('Full checkout flow', () => {
  it('pays and returns to the product with the stock updated', async () => {
    let stock = 7;
    const routes: Routes = defaultRoutes({
      'GET /api/products/2': () => ({ body: { ...products[1], stock } }),
      'POST /api/transactions': { status: 201, body: makeTransaction({ quantity: 2 }) },
      'POST /api/transactions/10/pay': () => {
        stock = 5;
        return {
          body: {
            transaction: makeTransaction({ status: 'APPROVED', quantity: 2 }),
            product: { id: 2, stock },
          },
        };
      },
    });
    const { calls } = mockApi(routes);
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/productos/2' });

    expect(await screen.findByText('7 unidades disponibles')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Cantidad'), '2');
    await user.click(screen.getByRole('button', { name: /Pagar con tarjeta de crédito/ }));

    // 1. Card + delivery modal
    await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
    await user.type(screen.getByLabelText('Titular de la tarjeta'), 'Ana Pérez');
    await user.type(screen.getByLabelText('Vencimiento'), '1230');
    await user.type(screen.getByLabelText('CVC'), '123');
    await user.type(screen.getByLabelText('Email'), 'ana@mail.com');
    await user.type(screen.getByLabelText('Dirección'), 'Calle 1 # 2-3');
    await user.type(screen.getByLabelText('Ciudad'), 'Bogotá');
    await user.type(screen.getByLabelText('Teléfono'), '3001234567');
    await user.click(screen.getByRole('button', { name: /Continuar al resumen/ }));

    // 2. Summary → edit → back to summary keeps the data
    await user.click(await screen.findByRole('button', { name: /Editar datos/ }));
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Bogotá');
    await user.click(screen.getByRole('button', { name: /Continuar al resumen/ }));
    await user.click(await screen.findByRole('button', { name: /^Pagar\s\$/ }));

    // 3. Result
    expect(await screen.findByText('¡Pago aprobado!')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/transactions')?.body).toMatchObject({ quantity: 2 });
    await user.click(screen.getByRole('button', { name: /Volver al producto/ }));

    // 4. Back on the product page: banner + refreshed stock, flow closed
    expect(await screen.findByText('5 unidades disponibles')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveClass('banner-ok');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Cantidad')).toHaveValue('1');
  });

  it('closing the modal or the summary returns to the product', async () => {
    mockApi(defaultRoutes());
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/productos/2' });
    await user.click(await screen.findByRole('button', { name: /Pagar con tarjeta de crédito/ }));
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Pagar con tarjeta de crédito/ }));
    await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
    await user.type(screen.getByLabelText('Titular de la tarjeta'), 'Ana');
    await user.type(screen.getByLabelText('Vencimiento'), '1230');
    await user.type(screen.getByLabelText('CVC'), '123');
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.type(screen.getByLabelText('Dirección'), 'x');
    await user.type(screen.getByLabelText('Ciudad'), 'y');
    await user.type(screen.getByLabelText('Teléfono'), '3001234567');
    await user.click(screen.getByRole('button', { name: /Continuar al resumen/ }));
    await screen.findByRole('button', { name: /^Pagar\s\$/ });
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
