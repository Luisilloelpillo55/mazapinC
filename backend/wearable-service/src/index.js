require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const http = require('node:http');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const { WebSocket, WebSocketServer } = require('ws');

const app = express();
const PORT = Number(process.env.WEARABLE_SERVICE_PORT || 4030);
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const USERS_SERVICE_URL = process.env.USERS_SERVICE_URL || 'http://localhost:4010';
const ALLOWED_ORIGINS = [
  FRONTEND_URL,
  'http://127.0.0.1:3000',
  'http://[::1]:3000',
  'http://localhost:8081',
  'http://127.0.0.1:8081',
];
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'mazapin',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});
const activeDevices = new Map();
const server = http.createServer(app);
const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

app.use(helmet());
app.use(cors({ origin: ALLOWED_ORIGINS }));
app.options('*', cors({ origin: ALLOWED_ORIGINS }));
app.use(express.json({ limit: '32kb' }));

function hashCredential(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function secureEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ''));
  const rightBuffer = Buffer.from(String(right || ''));
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function sendToDevice(deviceId, payload) {
  const connection = activeDevices.get(deviceId);
  if (!connection || connection.socket.readyState !== WebSocket.OPEN) return false;
  connection.socket.send(JSON.stringify(payload), error => {
    if (error) console.warn(`Failed to send to wearable ${deviceId}:`, error.message);
  });
  return true;
}

async function deliverPendingNotifications() {
  if (!activeDevices.size) return;
  const [rows] = await pool.query(`
    SELECT n.id, n.type, n.title, n.message, n.product_id AS productId,
           n.product_json AS productJson, n.created_at AS createdAt, d.device_id AS deviceId
    FROM wearable_notifications n
    JOIN wearable_devices d
      ON d.user_id = n.user_id
     AND d.revoked_at IS NULL
     AND n.created_at >= d.paired_at
    LEFT JOIN wearable_notification_deliveries delivered
      ON delivered.notification_id = n.id
     AND delivered.device_id = d.device_id
    WHERE delivered.notification_id IS NULL
    ORDER BY n.created_at ASC
    LIMIT 500
  `);

  for (const row of rows) {
    const connection = activeDevices.get(row.deviceId);
    if (!connection || connection.inFlight.has(row.id)) continue;
    let product = row.productJson;
    if (typeof product === 'string') {
      try {
        product = JSON.parse(product);
      } catch {
        product = null;
      }
    }
    connection.inFlight.add(row.id);
    if (!sendToDevice(row.deviceId, {
      type: 'notification',
      notification: {
        id: row.id,
        type: row.type,
        title: row.title,
        message: row.message,
        productId: row.productId,
        product,
        createdAt: row.createdAt,
      },
    })) {
      connection.inFlight.delete(row.id);
    }
  }
}

async function authenticateDevice(message) {
  const deviceId = String(message.deviceId || '');
  const deviceToken = String(message.deviceToken || '');
  if (!deviceId || deviceId.length > 64 || !deviceToken) return null;

  const [rows] = await pool.execute(
    `SELECT d.device_id AS deviceId, d.user_id AS userId, d.credential_hash AS credentialHash
     FROM wearable_devices d
     JOIN users u ON u.id = d.user_id
     WHERE d.device_id = ? AND d.revoked_at IS NULL AND u.status = 'enabled'
     LIMIT 1`,
    [deviceId],
  );
  const device = rows[0];
  if (!device || !secureEqual(device.credentialHash, hashCredential(deviceToken))) return null;
  return { deviceId: device.deviceId, userId: device.userId };
}

webSocketServer.on('connection', socket => {
  socket.isAlive = true;
  socket.deviceId = null;
  socket.inFlight = new Set();
  const authTimeout = setTimeout(() => socket.close(4003, 'Authentication required'), 10000);

  socket.on('pong', () => {
    socket.isAlive = true;
  });

  socket.on('message', async rawMessage => {
    let message;
    try {
      message = JSON.parse(rawMessage.toString());
    } catch {
      socket.close(4002, 'Invalid message');
      return;
    }

    if (!socket.deviceId) {
      if (message.type !== 'authenticate') {
        socket.close(4003, 'Authentication required');
        return;
      }
      try {
        const device = await authenticateDevice(message);
        if (!device) {
          socket.close(4003, 'Invalid device credentials');
          return;
        }
        clearTimeout(authTimeout);
        socket.deviceId = device.deviceId;
        socket.userId = device.userId;
        const previous = activeDevices.get(device.deviceId);
        if (previous && previous.socket !== socket) {
          previous.socket.close(4001, 'Replaced by a newer connection');
        }
        activeDevices.set(device.deviceId, { socket, userId: device.userId, inFlight: socket.inFlight });
        await pool.execute(
          'UPDATE wearable_devices SET last_seen_at = CURRENT_TIMESTAMP WHERE device_id = ?',
          [device.deviceId],
        );
        socket.send(JSON.stringify({ type: 'authenticated', deviceId: device.deviceId }));
        void deliverPendingNotifications().catch(error =>
          console.error('Wearable notification delivery failed:', error),
        );
      } catch (error) {
        console.error('Wearable WebSocket authentication failed:', error);
        socket.close(1011, 'Authentication failed');
      }
      return;
    }

    if (message.type === 'ack' && typeof message.id === 'string' && socket.inFlight.has(message.id)) {
      try {
        await pool.execute(
          `INSERT IGNORE INTO wearable_notification_deliveries (notification_id, device_id)
           VALUES (?, ?)`,
          [message.id, socket.deviceId],
        );
        socket.inFlight.delete(message.id);
      } catch (error) {
        console.error('Wearable notification acknowledgement failed:', error);
      }
    }
  });

  socket.on('close', () => {
    clearTimeout(authTimeout);
    if (socket.deviceId && activeDevices.get(socket.deviceId)?.socket === socket) {
      activeDevices.delete(socket.deviceId);
    }
  });
  socket.on('error', error => console.warn('Wearable WebSocket error:', error.message));
});

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname !== '/api/wearable/socket') {
    socket.destroy();
    return;
  }
  webSocketServer.handleUpgrade(request, socket, head, client => {
    webSocketServer.emit('connection', client, request);
  });
});

const heartbeat = setInterval(() => {
  for (const socket of webSocketServer.clients) {
    if (socket.isAlive === false) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
}, 30000);

const deliveryPoll = setInterval(() => {
  void deliverPendingNotifications().catch(error =>
    console.error('Wearable notification queue poll failed:', error),
  );
}, 1500);

app.get('/api/wearable/status', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT COUNT(*) AS registeredDevices FROM wearable_devices WHERE revoked_at IS NULL',
    );
    const connected = activeDevices.size > 0;
    res.json({
      connected,
      battery: null,
      lastSync: connected ? new Date().toISOString() : null,
      message: connected ? 'Wearable conectado por WebSocket.' : 'Wearable guardado; esperando conexión.',
      latestNotification: null,
      connectedWearables: activeDevices.size,
      registeredDevices: Number(rows[0].registeredDevices),
      alerts: [],
    });
  } catch (error) {
    console.error('Wearable status failed:', error);
    res.status(500).json({ error: 'No se pudo consultar el estado del wearable.' });
  }
});

app.post('/api/wearable/pair', async (req, res) => {
  const { pairingCode, code, deviceName } = req.body || {};
  const normalizedCode = String(pairingCode || code || '').trim().toUpperCase();
  const deviceId = String(req.body?.deviceId || crypto.randomUUID());

  if (!normalizedCode) return res.status(400).json({ error: 'Código de sincronización requerido.' });
  if (deviceId.length > 64 || !/^[A-Za-z0-9._:-]+$/.test(deviceId)) {
    return res.status(400).json({ error: 'Identificador de wearable inválido.' });
  }

  try {
    const usersResponse = await fetch(`${USERS_SERVICE_URL}/api/wearable/resolve-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: normalizedCode }),
      signal: AbortSignal.timeout(8000),
    });
    if (!usersResponse.ok) {
      const errorBody = await usersResponse.json().catch(() => null);
      return res.status(usersResponse.status).json({
        error: errorBody?.error || 'Código de sincronización inválido.',
      });
    }

    const data = await usersResponse.json();
    const userId = data.user?.id;
    if (!userId || !data.token) {
      return res.status(502).json({ error: 'El servicio de usuarios devolvió una sesión incompleta.' });
    }

    const deviceToken = crypto.randomBytes(32).toString('base64url');
    await pool.execute(
      `INSERT INTO wearable_devices
         (device_id, user_id, credential_hash, device_name, paired_at, last_seen_at, revoked_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, NULL, NULL)
       ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), credential_hash = VALUES(credential_hash),
         device_name = VALUES(device_name), paired_at = CURRENT_TIMESTAMP, last_seen_at = NULL, revoked_at = NULL`,
      [deviceId, userId, hashCredential(deviceToken), String(deviceName || 'Mazapin Wear').slice(0, 120)],
    );
    activeDevices.get(deviceId)?.socket.close(4001, 'Device paired again');

    return res.json({
      success: true,
      message: 'Wearable vinculado. Se reconectará automáticamente usando sus credenciales guardadas.',
      pairingCode: normalizedCode,
      token: data.token,
      deviceId,
      deviceToken,
      user: data.user,
      userId,
    });
  } catch (error) {
    console.error('Wearable pair failed:', error);
    return res.status(503).json({ error: 'No se pudo vincular el wearable con el servicio de usuarios.' });
  }
});

app.post('/api/wearable/unpair', async (req, res) => {
  const { deviceId, deviceToken } = req.body || {};
  try {
    if (deviceId && deviceToken) {
      const [result] = await pool.execute(
        `UPDATE wearable_devices SET revoked_at = CURRENT_TIMESTAMP
         WHERE device_id = ? AND credential_hash = ? AND revoked_at IS NULL`,
        [deviceId, hashCredential(deviceToken)],
      );
      if (result.affectedRows !== 1) {
        return res.status(401).json({ error: 'Credenciales de wearable inválidas.' });
      }
      activeDevices.get(deviceId)?.socket.close(4004, 'Device unpaired');
      return res.json({ success: true, message: 'Wearable desconectado correctamente.' });
    }

    const accountToken = req.headers.authorization?.replace(/^Bearer\s+/i, '') || req.body?.token;
    if (!accountToken) {
      return res.status(401).json({ error: 'Autenticación requerida para desconectar los wearables de la cuenta.' });
    }
    const response = await fetch(`${USERS_SERVICE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${accountToken}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return res.status(response.status).json({ error: 'No se pudo validar la sesión de la cuenta.' });
    }
    const { user } = await response.json();
    const [result] = await pool.execute(
      `UPDATE wearable_devices SET revoked_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND revoked_at IS NULL`,
      [user.id],
    );
    for (const connection of activeDevices.values()) {
      if (connection.userId === user.id) connection.socket.close(4004, 'Account unpaired');
    }
    return res.json({
      success: true,
      message: 'Wearables desconectados correctamente.',
      disconnectedDevices: result.affectedRows,
    });
  } catch (error) {
    console.error('Wearable unpair failed:', error);
    return res.status(500).json({ error: 'No se pudo desconectar el wearable.' });
  }
});

app.get('/api/wearable/token', (req, res) => {
  res.status(410).json({ error: 'El token global fue retirado; utiliza una sesión vinculada al dispositivo.' });
});

async function reserveProductFromWearable(productId, quantity, token) {
  if (!productId || !token) throw new Error('Falta productId o token de usuario para reservar desde el wearable.');

  const addResponse = await fetch(`${USERS_SERVICE_URL}/api/cart`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ productId, quantity: Number(quantity || 1), source: 'wearable' }),
    signal: AbortSignal.timeout(8000),
  });
  if (!addResponse.ok) {
    const errorBody = await addResponse.json().catch(() => null);
    throw new Error(errorBody?.error || 'No se pudo crear el artículo en el carrito del wearable.');
  }

  const cartData = await addResponse.json();
  const cartItem = cartData.item;
  if (!cartItem?.id) throw new Error('El wearable no devolvió un item válido del carrito.');

  const reserveResponse = await fetch(`${USERS_SERVICE_URL}/api/cart/${cartItem.id}/reserve`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!reserveResponse.ok) {
    const errorBody = await reserveResponse.json().catch(() => null);
    throw new Error(errorBody?.error || 'No se pudo reservar el artículo desde el wearable.');
  }

  const reserveData = await reserveResponse.json();
  return {
    cartItem,
    reservedItem: reserveData.item,
    wearableResponse: reserveData.wearableResponse || null,
  };
}

app.post('/api/wearable/interaction', async (req, res) => {
  const { action, productId, quantity } = req.body || {};
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '') || req.body?.token;

  if (typeof action === 'string' && action.startsWith('reserve:')) {
    try {
      const resolvedProductId = action.split(':')[1] || productId;
      const result = await reserveProductFromWearable(resolvedProductId, quantity, token);
      return res.json({
        action,
        success: true,
        message: `Reserva '${resolvedProductId}' aplicada desde wearable y sincronizada con la web.`,
        timestamp: new Date().toISOString(),
        ...result,
      });
    } catch (error) {
      return res.status(400).json({
        action,
        success: false,
        message: error.message || 'No se pudo procesar la reserva del wearable.',
        timestamp: new Date().toISOString(),
      });
    }
  }

  return res.json({
    action,
    success: true,
    message: `Acción '${action}' procesada por el servicio wearable.`,
    timestamp: new Date().toISOString(),
  });
});

server.listen(PORT, () => {
  console.log(`Mazapin Wearable Service running on http://localhost:${PORT}`);
});

async function shutdown() {
  clearInterval(heartbeat);
  clearInterval(deliveryPoll);
  for (const socket of webSocketServer.clients) socket.close(1001, 'Server shutting down');
  webSocketServer.close();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
