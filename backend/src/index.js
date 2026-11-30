require('dotenv').config();
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 4000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const JWT_SECRET = process.env.JWT_SECRET || 'mazapin-secret';
const JWT_EXPIRES_IN = '12h';

app.use(express.json());
app.use(cors({ origin: FRONTEND_URL }));

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido' });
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
    const connection = await db.getConnection();
    await connection.ping();
    connection.release();
    const [salesReport] = await db.getSalesReport('admin', null);
    res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime(), database: 'connected', salesReport });
  } catch (error) {
    res.status(503).json({ status: 'error', message: 'Database unavailable', error: error.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Nombre, correo y contraseña son obligatorios' });
    }

    const normalizedEmail = email.toLowerCase();
    const existing = await db.findUserByEmail(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese correo' });
    }

    const allowedRole = role === 'vendor' ? 'vendor' : 'customer';
    const user = {
      id: `u-${Date.now()}`,
      name,
      email: normalizedEmail,
      passwordHash: db.hashPassword(password),
      role: allowedRole,
      status: 'enabled',
      requirePasswordChange: false
    };

    const created = await db.createUser(user);
    const token = signToken(created);
    res.status(201).json({ user: created, token });
  } catch (error) {
    console.error('Error registering user:', error);
    res.status(500).json({ error: 'No se pudo crear la cuenta' });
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
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }
    if (user.status === 'disabled') {
      return res.status(403).json({ error: 'Cuenta deshabilitada' });
    }

    const passwordHash = db.hashPassword(password);
    if (passwordHash !== user.passwordHash) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }

    await db.updateLastLogin(user.id);
    const token = signToken(user);
    return res.json({ user, token });
  } catch (error) {
    console.error('Error logging in:', error);
    res.status(500).json({ error: 'No se pudo iniciar sesión' });
  }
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
    console.error('Error fetching current user:', error);
    res.status(500).json({ error: 'No se pudo obtener sesión' });
  }
});

app.get('/api/users', authMiddleware, adminOnly, async (req, res) => {
  try {
    const users = await db.getUsers();
    res.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'No se pudieron obtener los usuarios' });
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
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'No se pudo modificar el usuario' });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    const products = await db.getProducts();
    res.json(products);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Unable to fetch products' });
  }
});

app.get('/api/orders', authMiddleware, async (req, res) => {
  try {
    const orders = await db.getOrders(req.user.sub, req.user.role);
    res.json(orders);
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: 'Unable to fetch orders' });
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
    res.status(201).json({ success: true, order });
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({ error: 'Unable to create order' });
  }
});

app.get('/api/reports/sales', authMiddleware, async (req, res) => {
  try {
    const report = await db.getSalesByCategory(req.user.role, req.user.sub);
    res.json(report);
  } catch (error) {
    console.error('Error fetching report:', error);
    res.status(500).json({ error: 'Unable to fetch sales report' });
  }
});

(async () => {
  try {
    await db.seedDefaults();
    app.listen(PORT, () => {
      console.log(`Mazapin backend microservice running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Backend initialization error:', error);
    process.exit(1);
  }
})();
