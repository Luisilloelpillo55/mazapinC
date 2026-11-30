const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'mazapin',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true
});

async function getConnection() {
  return pool.getConnection();
}

async function getProducts() {
  const [rows] = await pool.query(
    `SELECT id, title, description, category, price, vendor_price AS vendorPrice, stock, badge, image
     FROM products
     ORDER BY title`
  );
  return rows.map(row => ({
    ...row,
    image: row.image || 'https://images.unsplash.com/photo-1517678032254-fa7be35a5d2c?auto=format&fit=crop&w=1200&q=80'
  }));
}

async function getOrders(userId, role) {
  const query = role === 'admin'
    ? `SELECT o.id, o.product_id AS productId, o.title, o.quantity, o.amount, o.method, o.order_type AS orderType,
              DATE_FORMAT(o.date, '%d/%m/%Y %H:%i') AS date
       FROM orders o
       ORDER BY o.date DESC
       LIMIT 50`
    : `SELECT o.id, o.product_id AS productId, o.title, o.quantity, o.amount, o.method, o.order_type AS orderType,
              DATE_FORMAT(o.date, '%d/%m/%Y %H:%i') AS date
       FROM orders o
       WHERE o.user_id = ?
       ORDER BY o.date DESC
       LIMIT 50`;

  const [rows] = role === 'admin' ? await pool.query(query) : await pool.query(query, [userId]);
  return rows;
}

async function insertOrder(order) {
  const id = order.id || `ord-${Date.now()}`;
  const now = new Date();

  await pool.query(
    `INSERT INTO orders (id, product_id, title, quantity, amount, method, order_type, user_id, date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, order.productId, order.title, order.quantity, order.amount, order.method, order.orderType || 'retail', order.userId, now]
  );

  return {
    id,
    ...order,
    date: now.toLocaleString('es-ES')
  };
}

async function getSalesByCategory(role, userId) {
  const query = role === 'admin'
    ? `SELECT p.category, SUM(o.amount) AS totalAmount, COUNT(*) AS orderCount
       FROM orders o
       JOIN products p ON p.id = o.product_id
       GROUP BY p.category
       ORDER BY totalAmount DESC`
    : `SELECT p.category, SUM(o.amount) AS totalAmount, COUNT(*) AS orderCount
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.user_id = ?
       GROUP BY p.category
       ORDER BY totalAmount DESC`;

  const [rows] = role === 'admin' ? await pool.query(query) : await pool.query(query, [userId]);
  return rows;
}

async function getSalesReport(role, userId) {
  const query = role === 'admin'
    ? `SELECT SUM(amount) AS totalSales, COUNT(*) AS totalOrders FROM orders`
    : `SELECT SUM(amount) AS totalSales, COUNT(*) AS totalOrders FROM orders WHERE user_id = ?`;

  const [rows] = role === 'admin' ? await pool.query(query) : await pool.query(query, [userId]);
  return rows;
}

async function findUserByEmail(email) {
  const [rows] = await pool.query(
    `SELECT id, name, email, password_hash AS passwordHash, role, status, created_at AS createdAt, updated_at AS updatedAt, last_login AS lastLogin, require_password_change AS requirePasswordChange
     FROM users
     WHERE email = ?`,
    [email]
  );
  return rows[0];
}

async function findUserById(id) {
  const [rows] = await pool.query(
    `SELECT id, name, email, role, status, created_at AS createdAt, updated_at AS updatedAt, last_login AS lastLogin, require_password_change AS requirePasswordChange
     FROM users
     WHERE id = ?`,
    [id]
  );
  return rows[0];
}

async function getUsers() {
  const [rows] = await pool.query(
    `SELECT id, name, email, role, status, created_at AS createdAt, last_login AS lastLogin
     FROM users
     ORDER BY role, name`
  );
  return rows;
}

async function createUser(user) {
  await pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, status, require_password_change)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [user.id, user.name, user.email, user.passwordHash, user.role, user.status || 'enabled', user.requirePasswordChange || false]
  );
  return findUserById(user.id);
}

async function updateUserStatus(id, status) {
  await pool.query(`UPDATE users SET status = ? WHERE id = ?`, [status, id]);
  return findUserById(id);
}

async function updateUserRole(id, role) {
  await pool.query(`UPDATE users SET role = ? WHERE id = ?`, [role, id]);
  return findUserById(id);
}

async function updateLastLogin(id) {
  await pool.query(`UPDATE users SET last_login = NOW() WHERE id = ?`, [id]);
}

async function seedDefaults() {
  const [productRows] = await pool.query(`SELECT COUNT(*) AS count FROM products`);
  if (productRows[0].count === 0) {
    await pool.query(
      `INSERT INTO products (id, title, description, category, price, vendor_price, stock, badge, image)
       VALUES
         ('prod-001', 'Mazapán Clásico', 'Mazapán tradicional con sabor a almendra y miel.', 'Clásicos', 3.50, 1.65, 98, 'Top', 'https://images.unsplash.com/photo-1517678032254-fa7be35a5d2c?auto=format&fit=crop&w=1200&q=80'),
         ('prod-002', 'Mazapán Premium', 'Mazapán relleno de frutos secos y cobertura de chocolate.', 'Premium', 5.90, 2.90, 56, 'Premium', 'https://images.unsplash.com/photo-1511689981-6500f673a0f7?auto=format&fit=crop&w=1200&q=80'),
         ('prod-003', 'Mazapán Especial', 'Mazapán gourmet con relleno cítrico de naranja y especias.', 'Especiales', 6.20, 3.20, 34, 'Nuevo', 'https://images.unsplash.com/photo-1587614382346-4ec4b4e281f8?auto=format&fit=crop&w=1200&q=80')`
    );
  }

  const [usersRows] = await pool.query(`SELECT COUNT(*) AS count FROM users`);
  if (usersRows[0].count === 0) {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role, status, require_password_change)
       VALUES
         ('u-admin', 'Administrador Demo', 'admin@mazapin.com', ?, 'admin', 'enabled', false),
         ('u-vendor', 'Proveedor Demo', 'proveedor@mazapin.com', ?, 'vendor', 'enabled', false),
         ('u-customer', 'Cliente Demo', 'cliente@mazapin.com', ?, 'customer', 'enabled', false),
         ('u-guest', 'Invitado Demo', 'invitado@mazapin.com', ?, 'customer', 'disabled', false)`,
      [
        hashPassword('admin123'),
        hashPassword('proveedor123'),
        hashPassword('cliente123'),
        hashPassword('invitado123')
      ]
    );
  }
}

function hashPassword(password) {
  return require('crypto').createHash('sha256').update(password).digest('hex');
}

module.exports = {
  getConnection,
  getProducts,
  getOrders,
  insertOrder,
  getSalesByCategory,
  getSalesReport,
  findUserByEmail,
  findUserById,
  getUsers,
  createUser,
  updateUserStatus,
  updateUserRole,
  updateLastLogin,
  seedDefaults,
  hashPassword
};
