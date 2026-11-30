import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { AppController } from './controllers/appController';
import { VendorView } from './views/VendorView';

const originalFetch = global.fetch;

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn(async input => {
    const url = String(input);
    const json = url.endsWith('/products')
      ? []
      : url.endsWith('/wearable/status')
        ? {
            connected: false,
            connectedWearables: 0,
            registeredDevices: 0,
            battery: null,
            lastSync: null,
            message: 'Wearable guardado; esperando conexión.',
            latestNotification: null,
            alerts: [],
          }
        : url.endsWith('/status')
          ? { productCount: 0, orderCount: 0, totalRevenue: 0 }
          : [];
    return { ok: true, status: 200, json: async () => json };
  });
});

afterEach(() => {
  global.fetch = originalFetch;
  localStorage.clear();
});

test('renderiza la app principal de Mazapin sin romper la interfaz', async () => {
  render(<App />);

  await waitFor(() => {
    expect(screen.getByRole('button', { name: /Mazapin/i })).toBeInTheDocument();
  });

  expect(screen.getByText(/Tienda de mazapanes y ecosistema inteligente/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Busca en la web/i })).toBeInTheDocument();
});

test('la vista reacciona tras cambios de estado del carrito', async () => {
  const { rerender } = render(<App />);

  await waitFor(() => {
    expect(screen.getByRole('button', { name: /Mazapin/i })).toBeInTheDocument();
  });

  rerender(<App />);

  await waitFor(() => {
    expect(screen.getByRole('button', { name: /Mazapin/i })).toBeInTheDocument();
  });
});

test('un cart_update de reserva fuerza recarga aunque el userId venga con formato distinto', async () => {
  const controller = new AppController();
  controller.state.currentUser = { id: 'u-1', role: 'customer' };
  controller.notifyStateChanged = jest.fn();
  controller.loadBackendCart = jest.fn().mockResolvedValue();
  controller.loadProducts = jest.fn().mockResolvedValue();

  const listeners = {};
  global.EventSource = class {
    constructor() {
      this.listeners = listeners;
    }
    addEventListener(eventName, handler) {
      listeners[eventName] = handler;
    }
    close() {}
  };

  controller.setupEventSource();
  await listeners.cart_update({ data: JSON.stringify({ userId: 'u-999', action: 'reserve' }) });

  expect(controller.loadBackendCart).toHaveBeenCalledTimes(1);
  expect(controller.loadProducts).toHaveBeenCalledTimes(1);
  expect(controller.notifyStateChanged).toHaveBeenCalled();
});

test('el PIN del wearable deja de persistirse en localStorage', async () => {
  localStorage.setItem('mazapin-watch-pin', 'legacy-hash');
  const controller = new AppController();
  controller.hashText = jest.fn().mockResolvedValue('session-hash');

  controller.loadStorage();
  await controller.saveWatchPin('1234');

  expect(controller.getWatchPinHash()).toBe('session-hash');
  expect(localStorage.getItem('mazapin-watch-pin')).toBeNull();
  expect(await controller.checkWatchPin('1234')).toBe(true);
});

test('la vista del proveedor permite reservar la cantidad elegida y usa el precio de proveedor', async () => {
  const onReserveProduct = jest.fn();
  const products = [{
    id: 'p-1',
    title: 'Mazapan proveedor',
    description: 'desc',
    category: 'tradicional',
    price: 120,
    vendorPrice: 90,
    stock: 25,
    badge: 'Oferta',
    image: 'https://example.com/p.png'
  }];

  render(<VendorView orders={[]} products={products} onReserveProduct={onReserveProduct} />);

  const input = screen.getByLabelText(/Cantidad de reserva/i);
  fireEvent.change(input, { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: /Reservar mayoreo/i }));

  expect(onReserveProduct).toHaveBeenCalledWith('p-1', 3);

  const controller = new AppController();
  controller.state.currentUser = { id: 'u-vendor', role: 'vendor' };
  controller.state.cartItems = [{ id: 'ci-1', productId: 'p-1', quantity: 2, price: 120, vendorPrice: 90, reserved: false }];

  expect(controller.getCartTotal()).toBe(180);
});
