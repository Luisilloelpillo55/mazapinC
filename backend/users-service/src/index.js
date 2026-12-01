require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { validateReportInput } = require('./report-validation');

const app = express();
const PORT = Number(process.env.USERS_SERVICE_PORT || 4010);
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const ALLOWED_ORIGINS = [
  FRONTEND_URL,
  'http://127.0.0.1:3000',
  'http://[::1]:3000',
  'http://localhost:8081',
  'http://127.0.0.1:8081'
];
const JWT_SECRET = process.env.JWT_SECRET || 'mazapin-secret';
const ACCESS_TOKEN_EXPIRES_IN = process.env.ACCESS_TOKEN_EXPIRES_IN || '15m';
const REFRESH_TOKEN_EXPIRES_IN = process.env.REFRESH_TOKEN_EXPIRES_IN || '7d';
const REFRESH_COOKIE_NAME = process.env.REFRESH_COOKIE_NAME || 'mazapin_refresh';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: 'lax',
  path: '/api/auth'
};

const events = require('./events');

app.use(helmet());
app.use(express.json());
app.use(cookieParser());
app.use(cors({ origin: ALLOWED_ORIGINS, credentials: true }));
app.options('*', cors({ origin: ALLOWED_ORIGINS, credentials: true }));

function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRES_IN });
}

function signRefreshToken(user) {
  return jwt.sign({ sub: user.id, tokenType: 'refresh' }, JWT_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES_IN });
}

function sendRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...REFRESH_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acceso exclusivo para administradores' });
  }
  next();
}

app.get('/api/status', async (req, res) => {
  try {
    const summary = await db.getStatusSummary();
    res.json(summary);
  } catch (error) {
    console.error('Status error:', error);
    res.status(500).json({ error: 'No se pudo obtener el estado del sistema' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const normalizedName = typeof name === 'string' ? name.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedName || normalizedName.length > 190
      || normalizedEmail.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
      || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Ingresa un nombre, un correo válido y una contraseña de al menos 6 caracteres.' });
    }
    const existingUser = await db.findUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese correo' });
    }

    const allowedRole = role === 'vendor' ? 'vendor' : 'customer';
    const user = {
      id: `u-${Date.now()}`,
      name: normalizedName,
      email: normalizedEmail,
      passwordHash: db.hashPassword(password),
      role: allowedRole,
      status: 'enabled',
      requirePasswordChange: false,
      wearablePairingCode: db.generateWearablePairingCode()
    };

    const createdUser = await db.createUser(user);
    const accessToken = signAccessToken(createdUser);
    const refreshToken = signRefreshToken(createdUser);
    sendRefreshCookie(res, refreshToken);

    return res.status(201).json({ user: createdUser, token: accessToken });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'No se pudo registrar el usuario' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Correo y contraseña son obligatorios' });
    }

    const user = await db.findUserByEmail(email.toLowerCase());
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    if (user.status === 'disabled') {
      return res.status(403).json({ error: 'Cuenta deshabilitada' });
    }
    const validPassword = db.comparePassword(password, user.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    await db.updateLastLogin(user.id);
    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    sendRefreshCookie(res, refreshToken);

    const responseUser = { ...user };
    delete responseUser.passwordHash;
    res.json({ user: responseUser, token: accessToken });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'No se pudo iniciar sesión' });
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  try {
    const refreshToken = req.cookies[REFRESH_COOKIE_NAME];
    if (!refreshToken) {
      return res.status(401).json({ error: 'Token de actualización no encontrado' });
    }

    const payload = jwt.verify(refreshToken, JWT_SECRET);
    if (payload.tokenType !== 'refresh') {
      return res.status(401).json({ error: 'Token de actualización inválido' });
    }

    const user = await db.findUserById(payload.sub);
    if (!user || user.status === 'disabled') {
      return res.status(401).json({ error: 'Usuario inválido o deshabilitado' });
    }

    const accessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user);
    sendRefreshCookie(res, newRefreshToken);

    res.json({ user, token: accessToken });
  } catch (error) {
    console.error('Refresh error:', error);
    res.status(401).json({ error: 'No se pudo renovar sesión' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, REFRESH_COOKIE_OPTIONS);
  res.json({ success: true });
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await db.findUserById(req.user.sub);
    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }
    if (user.status === 'disabled') {
      return res.status(403).json({ error: 'Cuenta deshabilitada' });
    }
    res.json({ user });
  } catch (error) {
    console.error('Me error:', error);
    res.status(500).json({ error: 'No se pudo obtener el usuario' });
  }
});

app.post('/api/wearable/resolve-code', async (req, res) => {
  try {
    const { code } = req.body || {};
    const normalizedCode = String(code || '').trim().toUpperCase();

    if (!normalizedCode) {
      return res.status(400).json({ error: 'Se requiere el código de sincronización del wearable.' });
    }

    const user = await db.findUserByPairingCode(normalizedCode);
    if (!user) {
      return res.status(404).json({ error: 'Código de sincronización inválido o no encontrado.' });
    }

    if (user.status === 'disabled') {
      return res.status(403).json({ error: 'La cuenta asociada a este código está deshabilitada.' });
    }

    const token = signAccessToken(user);
    return res.json({ success: true, user, token, pairingCode: normalizedCode });
  } catch (error) {
    console.error('Resolve wearable pairing code error:', error);
    res.status(500).json({ error: 'No se pudo resolver el código del wearable.' });
  }
});

app.post('/api/auth/wearable-session', async (req, res) => {
  try {
    const { deviceId, deviceToken } = req.body || {};
    if (typeof deviceId !== 'string' || typeof deviceToken !== 'string' || !deviceId || !deviceToken) {
      return res.status(400).json({ error: 'Se requieren las credenciales del wearable.' });
    }

    const user = await db.findWearableDeviceSession(deviceId, deviceToken);
    if (!user) return res.status(401).json({ error: 'Credenciales de wearable inválidas o revocadas.' });
    return res.json({ token: signAccessToken(user), user });
  } catch (error) {
    console.error('Wearable session refresh error:', error);
    return res.status(500).json({ error: 'No se pudo renovar la sesión del wearable.' });
  }
});

app.post('/api/users/:id/wearable-code', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.sub !== id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'No tienes permiso para renovar este código.' });
    }

    const nextCode = db.generateWearablePairingCode();
    const user = await db.query(
      `UPDATE users SET wearable_pairing_code = ? WHERE id = ?`,
      [nextCode, id]
    );

    const refreshedUser = await db.findUserById(id);
    return res.json({ success: true, user: refreshedUser, pairingCode: nextCode });
  } catch (error) {
    console.error('Regenerate wearable code error:', error);
    res.status(500).json({ error: 'No se pudo regenerar el código de sincronización.' });
  }
});

app.get('/api/users', authMiddleware, adminOnly, async (req, res) => {
  try {
    const users = await db.getUsers();
    res.json(users);
  } catch (error) {
    console.error('Users error:', error);
    res.status(500).json({ error: 'No se pudieron obtener usuarios' });
  }
});

app.get('/api/reports', authMiddleware, async (req, res) => {
  try {
    res.json(await db.getReports(req.user));
  } catch (error) {
    console.error('Reports error:', error);
    res.status(500).json({ error: 'No se pudieron obtener los reportes. Verifica que la migración de reportes esté aplicada.' });
  }
});

app.get('/api/reports/sales', authMiddleware, async (req, res) => {
  try {
    const report = await db.getSalesByCategory(req.user.role, req.user.sub);
    res.json(report);
  } catch (error) {
    console.error('Report error:', error);
    res.status(500).json({ error: 'No se pudo obtener el informe' });
  }
});

app.get('/api/reports/:id', authMiddleware, async (req, res) => {
  try {
    const report = await db.getReportById(String(req.params.id).trim(), req.user);
    if (!report) return res.status(404).json({ error: 'Reporte no encontrado.' });
    res.json(report);
  } catch (error) {
    console.error('Report lookup error:', error);
    res.status(500).json({ error: 'No se pudo consultar el reporte.' });
  }
});

app.post('/api/reports', authMiddleware, async (req, res) => {
  const payload = {
    id: typeof req.body?.id === 'string' ? req.body.id.trim().toUpperCase() : req.body?.id,
    equipo: typeof req.body?.equipo === 'string' ? req.body.equipo.trim() : req.body?.equipo,
    descripcion: typeof req.body?.descripcion === 'string' ? req.body.descripcion.trim() : req.body?.descripcion,
    prioridad: req.body?.prioridad || 'Media'
  };
  const validationErrors = validateReportInput(payload);
  if (validationErrors) {
    return res.status(400).json({ error: Object.values(validationErrors)[0], fields: validationErrors });
  }

  try {
    const report = await db.createReport({ ...payload, userId: req.user.sub });
    return res.status(201).json(report);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: `Ya existe un reporte con ID ${payload.id}.` });
    }
    console.error('Create report error:', error);
    return res.status(500).json({ error: 'No se pudo crear el reporte. Verifica que la migración de reportes esté aplicada.' });
  }
});

app.patch('/api/reports/:id', authMiddleware, async (req, res) => {
  const changes = {};
  for (const field of ['equipo', 'descripcion', 'prioridad']) {
    if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) changes[field] = req.body[field];
  }
  if (!Object.keys(changes).length) {
    return res.status(400).json({ error: 'Indica al menos un campo que quieras actualizar.' });
  }

  const validationErrors = validateReportInput(changes, { requireAll: false });
  if (validationErrors) {
    return res.status(400).json({ error: Object.values(validationErrors)[0], fields: validationErrors });
  }
  for (const field of ['equipo', 'descripcion']) {
    if (typeof changes[field] === 'string') changes[field] = changes[field].trim();
  }

  try {
    const report = await db.updateReport(String(req.params.id).trim(), changes, req.user);
    if (!report) return res.status(404).json({ error: 'Reporte no encontrado.' });
    return res.json(report);
  } catch (error) {
    console.error('Update report error:', error);
    return res.status(500).json({ error: 'No se pudo actualizar el reporte.' });
  }
});

app.delete('/api/reports/:id', authMiddleware, async (req, res) => {
  try {
    const id = String(req.params.id).trim();
    const deleted = await db.deleteReport(id, req.user);
    if (!deleted) return res.status(404).json({ error: 'Reporte no encontrado.' });
    return res.json({ success: true, id });
  } catch (error) {
    console.error('Delete report error:', error);
    return res.status(500).json({ error: 'No se pudo eliminar el reporte.' });
  }
});

app.patch('/api/users/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, role } = req.body;
    let updated = null;
    if (status) {
      updated = await db.updateUserStatus(id, status);
    }
    if (role) {
      updated = await db.updateUserRole(id, role);
    }
    if (!updated) {
      return res.status(400).json({ error: 'No se proporcionaron cambios válidos' });
    }
    res.json(updated);
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ error: 'No se pudo actualizar el usuario' });
  }
});

app.get('/api/orders', authMiddleware, async (req, res) => {
  try {
    const orders = await db.getOrders(req.user.sub, req.user.role);
    res.json(orders);
  } catch (error) {
    console.error('Orders error:', error);
    res.status(500).json({ error: 'No se pudieron obtener pedidos' });
  }
});

app.post('/api/orders', authMiddleware, async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      return res.status(403).json({ error: 'Administradores no pueden crear pedidos' });
    }
    const payload = {
      ...req.body,
      userId: req.user.sub,
      orderType: req.body.orderType || (req.user.role === 'vendor' ? 'wholesale' : 'retail')
    };
    const order = await db.insertOrder(payload);
    res.status(201).json({ order });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ error: 'No se pudo crear el pedido' });
  }
});

app.get('/api/cart', authMiddleware, async (req, res) => {
  try {
    const cartItems = await db.getCartItems(req.user.sub, req.user.role);
    res.json(cartItems);
  } catch (error) {
    console.error('Cart error:', error);
    res.status(500).json({ error: 'No se pudo obtener el carrito' });
  }
});

app.post('/api/cart', authMiddleware, async (req, res) => {
  try {
    const { productId, quantity, source } = req.body;
    if (!productId) {
      return res.status(400).json({ error: 'Se requiere productId' });
    }
    const item = await db.insertOrUpdateCartItem(req.user.sub, productId, quantity || 1, source || 'web', req.user.role);
    if (!item) {
      return res.status(200).json({ success: true, message: 'Artículo eliminado del carrito' });
    }
    res.status(201).json({ item });
  } catch (error) {
    console.error('Add cart item error:', error);
    res.status(500).json({ error: 'No se pudo agregar el artículo al carrito' });
  }
});

app.patch('/api/cart/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await db.updateCartItem(id, { quantity: req.body.quantity, reserved: req.body.reserved, userId: req.user.sub, userRole: req.user.role });
    if (!updated) {
      return res.status(404).json({ error: 'Artículo de carrito no encontrado' });
    }
    res.json({ item: updated });
  } catch (error) {
    console.error('Update cart item error:', error);
    res.status(500).json({ error: 'No se pudo actualizar el artículo del carrito' });
  }
});

app.delete('/api/cart/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    await db.deleteCartItem(id, req.user.sub);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete cart item error:', error);
    res.status(500).json({ error: 'No se pudo eliminar el artículo del carrito' });
  }
});

app.post('/api/cart/:id/reserve', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const item = await db.getCartItemById(id, req.user.sub);
    if (!item) {
      return res.status(404).json({ error: 'Artículo de carrito no encontrado' });
    }
    const reservedItem = await db.reserveCartItem(id, req.user.sub, req.user.role);
    if (!reservedItem) {
      return res.status(404).json({ error: 'Artículo de carrito no encontrado' });
    }
    let wearableResponse = null;
    try {
      const wearableUrl = process.env.WEARABLE_SERVICE_URL || 'http://localhost:4030';
      const wearableFetch = typeof fetch === 'function' ? fetch : null;
      if (wearableFetch) {
        const wearableRes = await wearableFetch(`${wearableUrl}/api/wearable/interaction`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: `reserve:${reservedItem.productId}`, quantity: reservedItem.quantity })
        });
        if (wearableRes.ok) {
          wearableResponse = await wearableRes.json();
        }
      }
    } catch (innerError) {
      console.warn('Wearable reserve warning:', innerError);
      wearableResponse = { success: false, message: 'No se pudo notificar al wearable' };
    }
    res.json({ item: reservedItem, wearableResponse });
  } catch (error) {
    console.error('Reserve cart item error:', error);
    res.status(500).json({ error: error.message || 'No se pudo reservar el artículo' });
  }
});

app.post('/api/cart/:id/unreserve', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const item = await db.getCartItemById(id, req.user.sub);
    if (!item) {
      return res.status(404).json({ error: 'Artículo de carrito no encontrado' });
    }
    const unreserved = await db.unreserveCartItem(id, req.user.sub);

    if (unreserved) {
      events.emit('cart_update', {
        userId: req.user.sub,
        productId: unreserved.productId || item.productId,
        quantity: unreserved.quantity || item.quantity,
        cartItem: unreserved,
        action: 'unreserve'
      });
    }

    res.json({ item: unreserved });
  } catch (error) {
    console.error('Unreserve cart item error:', error);
    res.status(500).json({ error: error.message || 'No se pudo quitar el apartado' });
  }
});

app.post('/api/cart/checkout', authMiddleware, async (req, res) => {
  try {
    const purchased = await db.checkoutCart(req.user.sub, req.user.role);
    res.json({ success: true, purchased });
  } catch (error) {
    console.error('Checkout error:', error);
    res.status(500).json({ error: error.message || 'No se pudo procesar el pago' });
  }
});

// Server-Sent Events endpoint for real-time updates (stock and cart)
app.get('/api/events', async (req, res) => {
  // support token in query string for Watch and web clients
  const token = req.query.token || '';
  let clientUserId = null;
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      clientUserId = payload.sub;
    } catch (e) {
      // ignore invalid token, treat as anonymous
    }
  }

  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders && res.flushHeaders();

  const send = (eventName, data) => {
    try {
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch (e) {
      // ignore
    }
  };

  const onStock = payload => send('stock_update', payload);
  const onCart = payload => {
    // if payload has userId, only send to matching client
    if (!payload.userId || payload.userId === clientUserId) {
      send('cart_update', payload);
    }
  };

  const onProductAdded = payload => {
    send('product_added', payload);
  };

  events.on('stock_update', onStock);
  events.on('cart_update', onCart);
  events.on('product_added', onProductAdded);

  req.on('close', () => {
    events.off('stock_update', onStock);
    events.off('cart_update', onCart);
    events.off('product_added', onProductAdded);
  });
});

app.post('/api/internal/product-added', async (req, res) => {
  try {
    const product = req.body || {};
    events.emit('product_added', product);
    res.json({ success: true, product, realtimeEventEmitted: true });
  } catch (error) {
    console.error('Internal product added notify error:', error);
    res.status(500).json({ error: 'No se pudo emitir el evento de producto' });
  }
});

(async () => {
  try {
    await db.ensureReservationOrderTracking();
    await db.seedDefaults();
    app.listen(PORT, () => {
      console.log(`Mazapin Users Service running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Users service startup failed:', error);
    process.exit(1);
  }
})();
