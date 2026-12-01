const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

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

const events = require('./events');

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

function generateWearablePairingCode() {
  return crypto.randomBytes(6).toString('hex').slice(0, 8).toUpperCase();
}

async function findUserByEmail(email) {
  const rows = await query(
    `SELECT id, name, email, password_hash AS passwordHash, role, status, wearable_pairing_code AS wearablePairingCode, created_at AS createdAt, updated_at AS updatedAt, last_login AS lastLogin, require_password_change AS requirePasswordChange
     FROM users
     WHERE email = ?`,
    [email]
  );
  return rows[0];
}

async function findUserById(id) {
  const rows = await query(
    `SELECT id, name, email, role, status, wearable_pairing_code AS wearablePairingCode, created_at AS createdAt, updated_at AS updatedAt, last_login AS lastLogin, require_password_change AS requirePasswordChange
     FROM users
     WHERE id = ?`,
    [id]
  );
  return rows[0];
}

async function findUserByPairingCode(code) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return null;

  const rows = await query(
    `SELECT id, name, email, role, status, wearable_pairing_code AS wearablePairingCode, created_at AS createdAt, updated_at AS updatedAt, last_login AS lastLogin, require_password_change AS requirePasswordChange
     FROM users
     WHERE UPPER(wearable_pairing_code) = ?`,
    [normalized]
  );
  return rows[0];
}

async function findWearableDeviceSession(deviceId, deviceToken) {
  const rows = await query(
    `SELECT d.credential_hash AS credentialHash, u.id, u.name, u.email, u.role, u.status
     FROM wearable_devices d
     JOIN users u ON u.id = d.user_id
     WHERE d.device_id = ? AND d.revoked_at IS NULL
     LIMIT 1`,
    [deviceId],
  );
  const result = rows[0];
  if (!result || result.status !== 'enabled' || typeof deviceToken !== 'string' || !deviceToken) return null;

  const expected = Buffer.from(result.credentialHash, 'hex');
  const actual = crypto.createHash('sha256').update(deviceToken).digest();
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;

  return {
    id: result.id,
    name: result.name,
    email: result.email,
    role: result.role,
    status: result.status,
  };
}

async function getUsers() {
  return query(
    `SELECT id, name, email, role, status, wearable_pairing_code AS wearablePairingCode, created_at AS createdAt, last_login AS lastLogin
     FROM users
     ORDER BY role ASC, name ASC`
  );
}

async function getReports(user) {
  const filters = user.role === 'admin' ? [] : ['WHERE user_id = ?'];
  const params = user.role === 'admin' ? [] : [user.sub];
  return query(
    `SELECT id, user_id AS userId, equipo, descripcion, prioridad,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS createdAt,
            DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updatedAt
     FROM reportes
     ${filters.join(' ')}
     ORDER BY created_at DESC, id ASC`,
    params
  );
}

async function getReportById(id, user) {
  const rows = await query(
    `SELECT id, user_id AS userId, equipo, descripcion, prioridad,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS createdAt,
            DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updatedAt
     FROM reportes
     WHERE id = ? AND (? = 'admin' OR user_id = ?)
     LIMIT 1`,
    [id, user.role, user.sub]
  );
  return rows[0] || null;
}

async function createReport(report) {
  await query(
    `INSERT INTO reportes (id, user_id, equipo, descripcion, prioridad)
     VALUES (?, ?, ?, ?, ?)`,
    [report.id, report.userId, report.equipo, report.descripcion, report.prioridad]
  );
  return getReportById(report.id, { role: 'admin', sub: report.userId });
}

async function updateReport(id, changes, user) {
  const fields = [];
  const params = [];
  for (const field of ['equipo', 'descripcion', 'prioridad']) {
    if (Object.prototype.hasOwnProperty.call(changes, field)) {
      fields.push(`${field} = ?`);
      params.push(changes[field]);
    }
  }
  if (!fields.length) return null;

  params.push(id, user.role, user.sub);
  await query(
    `UPDATE reportes SET ${fields.join(', ')}
     WHERE id = ? AND (? = 'admin' OR user_id = ?)`,
    params
  );
  return getReportById(id, user);
}

async function deleteReport(id, user) {
  const result = await query(
    `DELETE FROM reportes
     WHERE id = ? AND (? = 'admin' OR user_id = ?)`,
    [id, user.role, user.sub]
  );
  return result.affectedRows > 0;
}

async function createUser(user) {
  let wearablePairingCode = user.wearablePairingCode || generateWearablePairingCode();
  let attempts = 0;

  while (attempts < 8) {
    const existingUser = await findUserByPairingCode(wearablePairingCode);
    if (!existingUser) break;
    wearablePairingCode = generateWearablePairingCode();
    attempts += 1;
  }

  await query(
    `INSERT INTO users (id, name, email, password_hash, role, status, require_password_change, wearable_pairing_code)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [user.id, user.name, user.email, user.passwordHash, user.role, user.status || 'enabled', user.requirePasswordChange || false, wearablePairingCode]
  );

  const row = await findUserById(user.id);
  return row;
}

async function updateUserStatus(id, status) {
  await query(`UPDATE users SET status = ? WHERE id = ?`, [status, id]);
  return findUserById(id);
}

async function updateUserRole(id, role) {
  await query(`UPDATE users SET role = ? WHERE id = ?`, [role, id]);
  return findUserById(id);
}

async function updateLastLogin(id) {
  await query(`UPDATE users SET last_login = NOW() WHERE id = ?`, [id]);
}

async function insertOrder(order) {
  const id = order.id || `ord-${Date.now()}`;
  const now = new Date();
  await query(
    `INSERT INTO orders (id, product_id, title, quantity, amount, method, order_type, user_id, date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, order.productId, order.title, order.quantity, order.amount, order.method, order.orderType, order.userId, now]
  );
  return {
    id,
    productId: order.productId,
    title: order.title,
    quantity: order.quantity,
    amount: order.amount,
    method: order.method,
    orderType: order.orderType,
    date: now.toLocaleString('es-ES')
  };
}

async function getCartItems(userId, userRole = 'customer') {
  const rows = await query(
    `SELECT c.id, c.product_id AS productId, c.quantity, c.reserved, c.source,
            DATE_FORMAT(c.created_at, '%d/%m/%Y %H:%i') AS createdAt,
            DATE_FORMAT(c.updated_at, '%d/%m/%Y %H:%i') AS updatedAt,
            p.title,
            CASE WHEN ? = 'vendor' THEN p.vendor_price ELSE p.price END AS price,
            p.vendor_price AS vendorPrice,
            p.image, p.stock
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.user_id = ?
     ORDER BY c.created_at ASC`,
    [userRole, userId]
  );
  return rows.map(r => ({ ...r, reserved: Boolean(r.reserved) }));
}

async function getCartItemById(id, userId, userRole = 'customer') {
  const rows = await query(
    `SELECT c.id, c.product_id AS productId, c.quantity, c.reserved, c.source,
            DATE_FORMAT(c.created_at, '%d/%m/%Y %H:%i') AS createdAt,
            DATE_FORMAT(c.updated_at, '%d/%m/%Y %H:%i') AS updatedAt,
            p.title,
            CASE WHEN ? = 'vendor' THEN p.vendor_price ELSE p.price END AS price,
            p.vendor_price AS vendorPrice,
            p.image, p.stock
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.id = ? AND c.user_id = ?`,
    [userRole, id, userId]
  );
  if (!rows[0]) return null;
  return { ...rows[0], reserved: Boolean(rows[0].reserved) };
}

async function insertOrUpdateCartItem(userId, productId, quantity, source = 'web', userRole = 'customer') {
  const id = `cart-${Date.now()}`;
  const quantityValue = Number(quantity) || 1;
  if (quantityValue <= 0) {
    await query(`DELETE FROM cart_items WHERE user_id = ? AND product_id = ?`, [userId, productId]);
    return null;
  }

  await query(
    `INSERT INTO cart_items (id, user_id, product_id, quantity, source)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), source = VALUES(source), updated_at = CURRENT_TIMESTAMP`,
    [id, userId, productId, quantityValue, source]
  );

  const rows = await query(
    `SELECT c.id, c.product_id AS productId, c.quantity, c.reserved, c.source,
            DATE_FORMAT(c.created_at, '%d/%m/%Y %H:%i') AS createdAt,
            DATE_FORMAT(c.updated_at, '%d/%m/%Y %H:%i') AS updatedAt,
            p.title,
            CASE WHEN ? = 'vendor' THEN p.vendor_price ELSE p.price END AS price,
            p.vendor_price AS vendorPrice,
            p.image, p.stock
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.user_id = ? AND c.product_id = ?`,
    [userRole, userId, productId]
  );
  return rows[0];
}

async function updateCartItem(id, updates) {
  const columns = [];
  const params = [];

  if (updates.quantity !== undefined) {
    columns.push('quantity = ?');
    params.push(Number(updates.quantity) || 0);
  }
  if (updates.reserved !== undefined) {
    columns.push('reserved = ?');
    params.push(updates.reserved ? 1 : 0);
  }
  if (!columns.length) {
    return getCartItemById(id, updates.userId);
  }

  params.push(id);
  await query(`UPDATE cart_items SET ${columns.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, params);
  const rows = await query(
    `SELECT c.id, c.product_id AS productId, c.quantity, c.reserved, c.source,
            DATE_FORMAT(c.created_at, '%d/%m/%Y %H:%i') AS createdAt,
            DATE_FORMAT(c.updated_at, '%d/%m/%Y %H:%i') AS updatedAt,
            p.title,
            CASE WHEN ? = 'vendor' THEN p.vendor_price ELSE p.price END AS price,
            p.vendor_price AS vendorPrice,
            p.image, p.stock
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.id = ?`,
    [updates.userRole || 'customer', id]
  );
  return rows[0];
}

async function deleteCartItem(id, userId) {
  await query(`DELETE FROM cart_items WHERE id = ? AND user_id = ?`, [id, userId]);
}

async function reserveCartItem(id, userId, userRole = 'customer') {
  const connection = await pool.getConnection();
  let productId;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT c.id, c.product_id AS productId, c.quantity, c.reserved, c.source,
              p.title,
              CASE WHEN ? = 'vendor' THEN p.vendor_price ELSE p.price END AS price,
              p.stock
       FROM cart_items c
       JOIN products p ON p.id = c.product_id
       WHERE c.id = ? AND c.user_id = ?
       FOR UPDATE`,
      [userRole, id, userId]
    );
    const item = rows[0];
    if (!item) {
      await connection.rollback();
      return null;
    }
    if (item.reserved) {
      await connection.commit();
      return getCartItemById(id, userId, userRole);
    }
    if (item.quantity > item.stock) {
      throw new Error('No hay suficiente stock disponible para reservar esta cantidad');
    }

    productId = item.productId;
    const orderId = `ord-${crypto.randomUUID()}`;
    const now = new Date();
    const [stockUpdate] = await connection.query(
      'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
      [item.quantity, item.productId, item.quantity]
    );
    if (stockUpdate.affectedRows !== 1) {
      throw new Error('No hay suficiente stock disponible para reservar esta cantidad');
    }
    await connection.query(
      `UPDATE cart_items
       SET reserved = TRUE, reservation_order_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [orderId, id, userId]
    );
    await connection.query(
      `INSERT INTO orders (id, product_id, title, quantity, amount, method, order_type, user_id, date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        item.productId,
        item.title,
        item.quantity,
        Number((Number(item.price) * item.quantity).toFixed(2)),
        item.source || 'web',
        userRole === 'vendor' ? 'wholesale' : 'retail',
        userId,
        now,
      ]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const reservedItem = await getCartItemById(id, userId, userRole);
  try {
    const [rows] = await pool.query('SELECT stock FROM products WHERE id = ?', [productId]);
    const newStock = rows[0] ? rows[0].stock : null;
    events.emit('stock_update', { productId, stock: newStock });
    events.emit('cart_update', { userId, cartItem: reservedItem, action: 'reserve' });
  } catch (e) { console.warn('Emit stock_update failed', e); }
  return reservedItem;
}

async function unreserveCartItem(id, userId) {
  const connection = await pool.getConnection();
  let productId;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT c.id, c.product_id AS productId, c.quantity, c.reserved,
              c.reservation_order_id AS reservationOrderId
       FROM cart_items c
       WHERE c.id = ? AND c.user_id = ?
       FOR UPDATE`,
      [id, userId]
    );
    const item = rows[0];
    if (!item) {
      await connection.rollback();
      return null;
    }
    if (!item.reserved) {
      await connection.commit();
      return getCartItemById(id, userId);
    }

    productId = item.productId;
    await connection.query('UPDATE products SET stock = stock + ? WHERE id = ?', [item.quantity, item.productId]);
    await connection.query(
      `UPDATE cart_items
       SET reserved = FALSE, reservation_order_id = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ? AND reserved = TRUE`,
      [id, userId]
    );
    if (item.reservationOrderId) {
      await connection.query(
        'DELETE FROM orders WHERE id = ? AND user_id = ?',
        [item.reservationOrderId, userId]
      );
    }
    await connection.commit();
    const unreservedItem = await getCartItemById(id, userId);
    if (!unreservedItem) {
      throw new Error('No se pudo recuperar el artículo después de desaparecer');
    }

    try {
      const [stockRows] = await pool.query('SELECT stock FROM products WHERE id = ?', [productId]);
      const newStock = stockRows[0] ? stockRows[0].stock : null;
      events.emit('stock_update', { productId, stock: newStock });
      events.emit('cart_update', { userId, cartItem: unreservedItem, action: 'unreserve' });
    } catch (e) {
      console.warn('Emit stock_update failed', e);
    }
    return unreservedItem;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function checkoutCart(userId, userRole = 'customer') {
  const items = await query(
    `SELECT c.id, c.product_id AS productId, c.quantity, c.source,
            p.title,
            CASE WHEN ? = 'vendor' THEN p.vendor_price ELSE p.price END AS price,
            p.stock
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.user_id = ? AND c.reserved = FALSE`,
    [userRole, userId]
  );

  if (!items.length) {
    return [];
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const purchased = [];
    for (const item of items) {
      if (item.quantity > item.stock) {
        throw new Error(`No hay suficiente stock para ${item.title}`);
      }
      await connection.query(`UPDATE products SET stock = stock - ? WHERE id = ?`, [item.quantity, item.productId]);
      const orderId = `ord-${Date.now()}-${item.id}`;
      const now = new Date();
      await connection.query(
        `INSERT INTO orders (id, product_id, title, quantity, amount, method, order_type, user_id, date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, item.productId, item.title, item.quantity, Number((item.price * item.quantity).toFixed(2)), item.source || 'web', 'retail', userId, now]
      );
      await connection.query(`DELETE FROM cart_items WHERE id = ?`, [item.id]);
      purchased.push({ id: orderId, productId: item.productId, title: item.title, quantity: item.quantity, amount: Number((item.price * item.quantity).toFixed(2)), method: item.source || 'web', orderType: 'retail', date: now.toLocaleString('es-ES') });
    }

    await connection.commit();
      try {
        // emit stock updates for each purchased item
        for (const it of purchased) {
          const [rows] = await pool.query(`SELECT stock FROM products WHERE id = ?`, [it.productId]);
          const newStock = rows[0] ? rows[0].stock : null;
          events.emit('stock_update', { productId: it.productId, stock: newStock });
        }
        // emit cart update for this user (cleared)
        events.emit('cart_update', { userId, action: 'checkout', purchased });
      } catch (e) { console.warn('Emit stock_update failed', e); }
    return purchased;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function getOrders(userId, role) {
  if (role === 'admin') {
    return query(
      `SELECT o.id, o.product_id AS productId, o.title, o.quantity, o.amount, o.method, o.order_type AS orderType,
              DATE_FORMAT(o.date, '%d/%m/%Y %H:%i') AS date
       FROM orders o
       ORDER BY o.date DESC
       LIMIT 100`
    );
  }

  return query(
    `SELECT o.id, o.product_id AS productId, o.title, o.quantity, o.amount, o.method, o.order_type AS orderType,
            DATE_FORMAT(o.date, '%d/%m/%Y %H:%i') AS date
     FROM orders o
     WHERE o.user_id = ?
     ORDER BY o.date DESC
     LIMIT 100`,
    [userId]
  );
}

async function getSalesByCategory(role, userId) {
  if (role === 'admin') {
    return query(
      `SELECT p.category, SUM(o.amount) AS totalAmount, COUNT(*) AS orderCount
       FROM orders o
       JOIN products p ON p.id = o.product_id
       GROUP BY p.category
       ORDER BY totalAmount DESC`
    );
  }

  return query(
    `SELECT p.category, SUM(o.amount) AS totalAmount, COUNT(*) AS orderCount
     FROM orders o
     JOIN products p ON p.id = o.product_id
     WHERE o.user_id = ?
     GROUP BY p.category
     ORDER BY totalAmount DESC`,
    [userId]
  );
}

async function getStatusSummary() {
  const [[productCount]] = await pool.query(`SELECT COUNT(*) AS productCount FROM products`);
  const [[orderCount]] = await pool.query(`SELECT COUNT(*) AS orderCount FROM orders`);
  const [[totalRevenue]] = await pool.query(`SELECT COALESCE(SUM(amount), 0) AS totalRevenue FROM orders`);
  return {
    productCount: productCount?.productCount || 0,
    orderCount: orderCount?.orderCount || 0,
    totalRevenue: Number(totalRevenue?.totalRevenue || 0)
  };
}

async function ensureReservationOrderTracking() {
  const [columns] = await pool.query(
    `SELECT COUNT(*) AS columnCount
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'cart_items'
       AND column_name = 'reservation_order_id'`
  );
  const needsBackfill = Number(columns[0].columnCount) === 0;
  if (needsBackfill) {
    await pool.query('ALTER TABLE cart_items ADD COLUMN reservation_order_id VARCHAR(64) NULL AFTER reserved');
    await pool.query(
      `UPDATE cart_items AS c
       SET reservation_order_id = (
         SELECT o.id
         FROM orders AS o
         WHERE o.user_id = c.user_id AND o.product_id = c.product_id
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT 1
       )
       WHERE c.reserved = TRUE AND c.reservation_order_id IS NULL`
    );
  }
}

async function seedDefaults() {
  const [usersRows] = await pool.query(`SELECT COUNT(*) AS count FROM users`);
  if (usersRows[0].count === 0) {
    await query(
      `INSERT INTO users (id, name, email, password_hash, role, status, wearable_pairing_code, require_password_change)
       VALUES
       (?, ?, ?, ?, 'admin', 'enabled', ?, false),
       (?, ?, ?, ?, 'vendor', 'enabled', ?, false),
       (?, ?, ?, ?, 'customer', 'enabled', ?, false)`,
      [
        'u-admin', 'Administrador Demo', 'admin@mazapin.com', bcrypt.hashSync('admin123', 10), generateWearablePairingCode(),
        'u-vendor', 'Proveedor Demo', 'proveedor@mazapin.com', bcrypt.hashSync('proveedor123', 10), generateWearablePairingCode(),
        'u-customer', 'Cliente Demo', 'cliente@mazapin.com', bcrypt.hashSync('cliente123', 10), generateWearablePairingCode()
      ]
    );
  }
}

module.exports = {
  query,
  findUserByEmail,
  findUserById,
  findUserByPairingCode,
  findWearableDeviceSession,
  getUsers,
  getReports,
  getReportById,
  createReport,
  updateReport,
  deleteReport,
  createUser,
  updateUserStatus,
  updateUserRole,
  updateLastLogin,
  insertOrder,
  getOrders,
  getSalesByCategory,
  getStatusSummary,
  ensureReservationOrderTracking,
  seedDefaults,
  getCartItems,
  getCartItemById,
  insertOrUpdateCartItem,
  updateCartItem,
  deleteCartItem,
  reserveCartItem,
  unreserveCartItem,
  checkoutCart,
  hashPassword: password => bcrypt.hashSync(password, 10),
  comparePassword: (password, hash) => bcrypt.compareSync(password, hash),
  generateWearablePairingCode
};
