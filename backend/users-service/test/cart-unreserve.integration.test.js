const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');

const baseUrl = (process.env.MAZAPIN_API_URL || '').replace(/\/+$/, '');
const enabled = Boolean(baseUrl && process.env.DB_NAME);

async function removeTestAccount(email) {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
  });

  try {
    await connection.beginTransaction();
    const [users] = await connection.execute('SELECT id FROM users WHERE email = ?', [email]);
    for (const user of users) {
      await connection.execute(
        `UPDATE products p
         JOIN cart_items c ON c.product_id = p.id
         SET p.stock = p.stock + c.quantity
         WHERE c.user_id = ? AND c.reserved = TRUE`,
        [user.id],
      );
      await connection.execute('DELETE FROM orders WHERE user_id = ?', [user.id]);
      await connection.execute('DELETE FROM cart_items WHERE user_id = ?', [user.id]);
      await connection.execute('DELETE FROM users WHERE id = ?', [user.id]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

test('unreserving removes its reservation order without deleting an earlier same-product order', { skip: !enabled }, async () => {
  const suffix = randomUUID();
  const email = `pw-unreserve-${suffix}@example.test`;
  const password = `Test-${suffix}`;

  try {
    const registerResponse = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Playwright Unreserve Test', email, password, role: 'customer' }),
    });
    assert.equal(registerResponse.status, 201);
    const session = await registerResponse.json();
    const auth = { Authorization: `Bearer ${session.token}` };

    const productsResponse = await fetch(`${baseUrl}/products`);
    assert.equal(productsResponse.status, 200);
    const products = await productsResponse.json();
    const product = products.find(candidate => candidate.stock > 0);
    assert.ok(product, 'test database needs a product with available stock');
    const originalStock = product.stock;
    const existingOrderId = `pw-existing-${suffix}`;

    const existingOrderResponse = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: existingOrderId,
        productId: product.id,
        title: product.title,
        quantity: 1,
        amount: product.price,
        method: 'web',
        orderType: 'retail',
      }),
    });
    assert.equal(existingOrderResponse.status, 201);

    const addResponse = await fetch(`${baseUrl}/cart`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: product.id, quantity: 1, source: 'wearable' }),
    });
    assert.equal(addResponse.status, 201);
    const { item } = await addResponse.json();

    const reserveResponse = await fetch(`${baseUrl}/cart/${item.id}/reserve`, {
      method: 'POST',
      headers: auth,
    });
    assert.equal(reserveResponse.status, 200);
    assert.equal((await reserveResponse.json()).item.reserved, true);

    const unreserveResponse = await fetch(`${baseUrl}/cart/${item.id}/unreserve`, {
      method: 'POST',
      headers: auth,
    });
    assert.equal(unreserveResponse.status, 200);
    assert.equal((await unreserveResponse.json()).item.reserved, false);

    const cartResponse = await fetch(`${baseUrl}/cart`, { headers: auth });
    const cart = await cartResponse.json();
    assert.equal(cart.find(cartItem => cartItem.id === item.id).reserved, false);

    const ordersResponse = await fetch(`${baseUrl}/orders`, { headers: auth });
    const orders = await ordersResponse.json();
    assert.deepEqual(orders.map(order => order.id), [existingOrderId]);

    const updatedProducts = await (await fetch(`${baseUrl}/products`)).json();
    assert.equal(updatedProducts.find(candidate => candidate.id === product.id).stock, originalStock);
  } finally {
    await removeTestAccount(email);
  }
});
