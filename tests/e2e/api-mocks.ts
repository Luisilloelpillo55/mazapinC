import type { Page } from '@playwright/test';

export const demoProducts = [
  {
    id: 'prod-001',
    title: 'Mazapán Clásico',
    description: 'Mazapán tradicional con sabor a almendra y miel.',
    category: 'Clásicos',
    price: 3.5,
    vendorPrice: 1.65,
    stock: 98,
    badge: 'Top',
    image: '',
  },
  {
    id: 'prod-002',
    title: 'Mazapán Premium',
    description: 'Mazapán relleno de frutos secos.',
    category: 'Premium',
    price: 5.9,
    vendorPrice: 2.9,
    stock: 56,
    badge: 'Premium',
    image: '',
  },
];

export async function installApiMocks(
  page: Page,
  options: { role?: 'admin' | 'customer' | 'vendor'; failProducts?: boolean } = {},
) {
  const role = options.role || 'customer';
  const user = {
    id: `u-${role}`,
    name: role === 'admin' ? 'Administrador Demo' : role === 'vendor' ? 'Proveedor Demo' : 'Cliente Demo',
    email: role === 'admin' ? 'admin@mazapin.com' : role === 'vendor' ? 'proveedor@mazapin.com' : 'cliente@mazapin.com',
    role,
    status: 'enabled',
    wearablePairingCode: 'PWTEST01',
  };
  const products = [...demoProducts];
  let authenticated = false;

  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    let body: Record<string, unknown> = {};
    try {
      body = request.postDataJSON() as Record<string, unknown>;
    } catch {
      body = {};
    }

    if (path === '/products' && request.method() === 'GET') {
      if (options.failProducts) {
        await route.fulfill({ status: 503, json: { error: 'API de prueba no disponible.' } });
      } else {
        await route.fulfill({ status: 200, json: products });
      }
      return;
    }
    if (path === '/products' && request.method() === 'POST') {
      const created = { ...body, id: 'prod-created', image: body.image || '' };
      products.unshift(created as (typeof products)[number]);
      await route.fulfill({ status: 201, json: created });
      return;
    }
    if (path === '/auth/login' && request.method() === 'POST') {
      authenticated = true;
      await route.fulfill({ status: 200, json: { user, token: 'playwright-access-token' } });
      return;
    }
    if (path === '/auth/register' && request.method() === 'POST') {
      authenticated = true;
      await route.fulfill({ status: 201, json: { user, token: 'playwright-access-token' } });
      return;
    }
    if (path === '/auth/me') {
      await route.fulfill({ status: 200, json: { user } });
      return;
    }
    if (path === '/auth/refresh') {
      if (!authenticated) {
        await route.fulfill({ status: 401, json: { error: 'Sesión no encontrada.' } });
        return;
      }
      await route.fulfill({ status: 200, json: { token: 'playwright-access-token' } });
      return;
    }
    if (path === '/auth/logout') {
      authenticated = false;
      await route.fulfill({ status: 200, json: { success: true } });
      return;
    }
    if (path === '/status') {
      await route.fulfill({
        status: 200,
        json: { productCount: products.length, orderCount: 0, totalRevenue: 0 },
      });
      return;
    }
    if (path === '/wearable/status') {
      await route.fulfill({
        status: 200,
        json: {
          connected: false,
          connectedWearables: 0,
          registeredDevices: 0,
          battery: null,
          lastSync: null,
          message: 'Wearable guardado; esperando conexión.',
          latestNotification: null,
          alerts: [],
        },
      });
      return;
    }
    if (path === '/search') {
      await route.fulfill({
        status: 200,
        json: { hits: products, tookMs: 0, source: 'fallback' },
      });
      return;
    }
    if (path === '/users') {
      await route.fulfill({
        status: 200,
        json: [
          user,
          { id: 'u-vendor', name: 'Proveedor Demo', email: 'proveedor@mazapin.com', role: 'vendor', status: 'enabled' },
          { id: 'u-customer', name: 'Cliente Demo', email: 'cliente@mazapin.com', role: 'customer', status: 'enabled' },
        ],
      });
      return;
    }
    if (path === '/reports/sales' || path === '/orders' || path === '/cart') {
      await route.fulfill({ status: 200, json: [] });
      return;
    }
    if (path.startsWith('/users/') && path.endsWith('/wearable-code')) {
      await route.fulfill({
        status: 200,
        json: { success: true, user: { ...user, wearablePairingCode: 'PWTEST02' }, pairingCode: 'PWTEST02' },
      });
      return;
    }
    if (path.startsWith('/wearable/')) {
      await route.fulfill({ status: 200, json: { success: true, message: 'Operación de prueba aceptada.' } });
      return;
    }

    await route.fulfill({ status: 200, json: { success: true } });
  });
}