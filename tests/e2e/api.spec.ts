import { expect, test } from '@playwright/test';

const apiBaseUrl = (process.env.MAZAPIN_API_URL || 'http://127.0.0.1:4000/api').replace(/\/+$/, '');
const adminEmail = process.env.MAZAPIN_ADMIN_EMAIL || 'admin@mazapin.com';
const adminPassword = process.env.MAZAPIN_ADMIN_PASSWORD || 'admin123';
const customerEmail = process.env.MAZAPIN_CUSTOMER_EMAIL || 'cliente@mazapin.com';
const customerPassword = process.env.MAZAPIN_CUSTOMER_PASSWORD || 'cliente123';

test.describe('API Gateway and microservice contracts', () => {
  test('gateway and service read endpoints return valid responses', async ({ request }) => {
    const gateway = await request.get(`${apiBaseUrl}`);
    expect(gateway.status()).toBe(200);
    expect((await gateway.json()).service).toContain('API Gateway');

    const [status, products, search, wearable] = await Promise.all([
      request.get(`${apiBaseUrl}/status`),
      request.get(`${apiBaseUrl}/products`),
      request.get(`${apiBaseUrl}/search?q=mazapan`),
      request.get(`${apiBaseUrl}/wearable/status`),
    ]);

    expect(status.status()).toBe(200);
    expect(typeof (await status.json()).productCount).toBe('number');
    expect(products.status()).toBe(200);
    expect(Array.isArray(await products.json())).toBe(true);
    expect(search.status()).toBe(200);
    expect(Array.isArray((await search.json()).hits)).toBe(true);
    expect(wearable.status()).toBe(200);
    expect(typeof (await wearable.json()).connected).toBe('boolean');
  });

  test('authentication rejects invalid credentials and malformed registrations', async ({ request }) => {
    const invalidLogin = await request.post(`${apiBaseUrl}/auth/login`, {
      data: { email: 'invalid@example.test', password: 'wrong-password' },
    });
    expect(invalidLogin.status()).toBe(401);

    const invalidRegistration = await request.post(`${apiBaseUrl}/auth/register`, {
      data: { name: '', email: 'not-an-email', password: '123' },
    });
    expect(invalidRegistration.status()).toBe(400);

    const missingIdentity = await request.get(`${apiBaseUrl}/auth/me`);
    expect(missingIdentity.status()).toBe(401);
  });

  test('private user, order, cart and report endpoints require authentication', async ({ request }) => {
    const checks = await Promise.all([
      request.get(`${apiBaseUrl}/users`),
      request.get(`${apiBaseUrl}/orders`),
      request.post(`${apiBaseUrl}/orders`, { data: {} }),
      request.get(`${apiBaseUrl}/cart`),
      request.post(`${apiBaseUrl}/cart`, { data: {} }),
      request.get(`${apiBaseUrl}/reports`),
      request.post(`${apiBaseUrl}/reports`, { data: {} }),
      request.get(`${apiBaseUrl}/reports/sales`),
    ]);
    expect(checks.map(response => response.status())).toEqual(Array(checks.length).fill(401));
  });

  test('wearable pairing rejects missing and unknown account codes', async ({ request }) => {
    const missingCode = await request.post(`${apiBaseUrl}/wearable/pair`, { data: {} });
    expect(missingCode.status()).toBe(400);

    const unknownCode = await request.post(`${apiBaseUrl}/wearable/pair`, {
      data: { pairingCode: 'PW-INVALID-CODE', deviceId: 'pw-invalid-device' },
    });
    expect(unknownCode.status()).toBe(404);

    const missingUnpairCredentials = await request.post(`${apiBaseUrl}/wearable/unpair`, { data: {} });
    expect(missingUnpairCredentials.status()).toBe(401);
  });

  test('product creation rejects anonymous and non-admin callers', async ({ request }) => {
    const product = {
      title: 'No debe crearse',
      description: 'Prueba de autorización.',
      category: 'Pruebas',
      price: 2,
      vendorPrice: 1,
      stock: 1,
    };
    const anonymous = await request.post(`${apiBaseUrl}/products`, { data: product });
    expect(anonymous.status()).toBe(401);

    const customerLogin = await request.post(`${apiBaseUrl}/auth/login`, {
      data: { email: customerEmail, password: customerPassword },
    });
    expect(customerLogin.status()).toBe(200);
    const customer = await customerLogin.json();
    const forbidden = await request.post(`${apiBaseUrl}/products`, {
      data: product,
      headers: { Authorization: `Bearer ${customer.token}` },
    });
    expect(forbidden.status()).toBe(403);
  });

  test('admin token is accepted for authenticated account access', async ({ request }) => {
    const login = await request.post(`${apiBaseUrl}/auth/login`, {
      data: { email: adminEmail, password: adminPassword },
    });
    expect(login.status()).toBe(200);
    const session = await login.json();
    expect(session.token).toBeTruthy();
    expect(session.user.role).toBe('admin');
    expect(session.user).not.toHaveProperty('passwordHash');

    const currentUser = await request.get(`${apiBaseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(currentUser.status()).toBe(200);
    expect((await currentUser.json()).user.email).toBe(adminEmail);

    const [users, sales] = await Promise.all([
      request.get(`${apiBaseUrl}/users`, { headers: { Authorization: `Bearer ${session.token}` } }),
      request.get(`${apiBaseUrl}/reports/sales`, { headers: { Authorization: `Bearer ${session.token}` } }),
    ]);
    expect(users.status()).toBe(200);
    expect(Array.isArray(await users.json())).toBe(true);
    expect(sales.status()).toBe(200);
    expect(Array.isArray(await sales.json())).toBe(true);
  });
});
