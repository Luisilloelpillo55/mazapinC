const { spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');

const backendRequire = createRequire(resolve(process.cwd(), 'backend', 'wearable-service', 'package.json'));
backendRequire('dotenv').config({ path: resolve(process.cwd(), 'backend', '.env') });
const mysql = backendRequire('mysql2/promise');
const bcrypt = createRequire(resolve(process.cwd(), 'backend', 'users-service', 'package.json'))('bcryptjs');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const apiBaseUrl = process.env.MAZAPIN_API_URL || 'http://127.0.0.1:4000/api';

async function createTestAccounts() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mazapin',
  });
  const suffix = randomUUID();
  const admin = {
    id: `pw-admin-${suffix}`,
    email: `pw-admin-${suffix}@example.test`,
    password: randomBytes(24).toString('base64url'),
    code: randomBytes(8).toString('hex').toUpperCase(),
    name: 'Playwright Test Admin',
  };
  const customer = {
    id: `pw-customer-${suffix}`,
    email: `pw-customer-${suffix}@example.test`,
    password: randomBytes(24).toString('base64url'),
    code: randomBytes(8).toString('hex').toUpperCase(),
    name: 'Playwright Test Customer',
  };

  try {
    await connection.beginTransaction();
    for (const [user, role] of [[admin, 'admin'], [customer, 'customer']]) {
      await connection.execute(
        `INSERT INTO users (id, name, email, password_hash, role, status, wearable_pairing_code, require_password_change)
         VALUES (?, ?, ?, ?, ?, 'enabled', ?, false)`,
        [user.id, user.name, user.email, bcrypt.hashSync(user.password, 10), role, user.code],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }

  return {
    admin,
    customer,
    env: {
      ...process.env,
      CI: process.env.CI || 'true',
      MAZAPIN_API_URL: apiBaseUrl,
      MAZAPIN_TEST_EMAIL: admin.email,
      MAZAPIN_TEST_PASSWORD: admin.password,
      MAZAPIN_ADMIN_EMAIL: admin.email,
      MAZAPIN_ADMIN_PASSWORD: admin.password,
      MAZAPIN_CUSTOMER_EMAIL: customer.email,
      MAZAPIN_CUSTOMER_PASSWORD: customer.password,
      EXPO_PUBLIC_API_URL: apiBaseUrl,
      REACT_APP_API_BASE_URL: apiBaseUrl,
    },
  };
}

async function removeTestAccounts(adminId, customerId) {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mazapin',
  });

  try {
    const [rows] = await connection.execute(
      `SELECT DISTINCT product_id AS productId FROM wearable_notifications
       WHERE user_id = ? AND message LIKE 'Se agregó PW-E2E wearable %' AND product_id IS NOT NULL`,
      [adminId],
    );
    await connection.execute(
      `DELETE FROM wearable_notifications
       WHERE user_id = ? AND message LIKE 'Se agregó PW-E2E wearable %'`,
      [adminId],
    );
    for (const row of rows) {
      await connection.execute('DELETE FROM products WHERE id = ?', [row.productId]);
    }
    await connection.execute('DELETE FROM users WHERE id IN (?, ?)', [adminId, customerId]);
  } finally {
    await connection.end();
  }
}

async function run() {
  const fixtures = await createTestAccounts();
  const commands = [
    [npm, ['run', 'lint']],
    [npx, ['tsc', '--noEmit']],
    [npm, ['--prefix', 'backend/users-service', 'test']],
    [npm, ['--prefix', 'web', 'run', 'test:ci']],
    [npm, ['--prefix', 'web', 'run', 'build'], { CI: 'false' }],
    [npx, ['expo', 'export', '--platform', 'web']],
    [npm, ['run', 'test:e2e']],
  ];

  try {
    for (const [command, args, overrides = {}] of commands) {
      const result = spawnSync(command, args, {
        cwd: process.cwd(),
        env: { ...fixtures.env, ...overrides },
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      if (result.error) {
        throw new Error(`Could not run ${command}: ${result.error.message}`);
      }
      if (result.status !== 0) {
        process.exitCode = typeof result.status === 'number' ? result.status : 1;
        return;
      }
    }
  } finally {
    await removeTestAccounts(fixtures.admin.id, fixtures.customer.id);
  }
}

run().catch(error => {
  console.error('Validation gate failed:', error.message);
  process.exitCode = 1;
});
