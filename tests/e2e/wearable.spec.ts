import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { expect, test } from '@playwright/test';

const apiBaseUrl = (process.env.MAZAPIN_API_URL || 'http://127.0.0.1:4000/api').replace(/\/+$/, '');
const adminEmail = process.env.MAZAPIN_ADMIN_EMAIL || 'admin@mazapin.com';
const adminPassword = process.env.MAZAPIN_ADMIN_PASSWORD || 'admin123';
const backendRequire = createRequire(resolve(process.cwd(), 'backend', 'wearable-service', 'package.json'));
const mysql = backendRequire('mysql2/promise') as {
  createConnection: (options: Record<string, unknown>) => Promise<{
    execute: (sql: string, values?: unknown[]) => Promise<[unknown, unknown]>;
    end: () => Promise<void>;
  }>;
};

interface SocketMessage {
  type: string;
  deviceId?: string;
  notification?: {
    id: string;
    product?: { title?: string };
  };
}

function waitForMessage(socket: WebSocket, type: string, timeoutMs = 12_000) {
  return new Promise<SocketMessage>((resolveMessage, reject) => {
    const timeout = setTimeout(() => {
      socket.removeEventListener('message', onMessage);
      reject(new Error(`Timed out waiting for WebSocket message '${type}'.`));
    }, timeoutMs);

    const onMessage = (event: MessageEvent) => {
      const message = JSON.parse(String(event.data)) as SocketMessage;
      if (message.type !== type) return;
      clearTimeout(timeout);
      socket.removeEventListener('message', onMessage);
      resolveMessage(message);
    };
    socket.addEventListener('message', onMessage);
  });
}

test.describe('Wearable WebSocket delivery', () => {
  test('authenticates, receives a new-product event, and persists its acknowledgement', async ({ request }) => {
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'mazapin',
    });
    let deviceId = '';
    let deviceToken = '';
    let productId = '';
    let socket: WebSocket | undefined;

    try {
      const login = await request.post(`${apiBaseUrl}/auth/login`, {
        data: { email: adminEmail, password: adminPassword },
      });
      expect(login.status()).toBe(200);
      const session = await login.json();
      expect(session.user.wearablePairingCode).toBeTruthy();

      deviceId = `pw-${randomUUID()}`;
      const pairing = await request.post(`${apiBaseUrl}/wearable/pair`, {
        data: {
          pairingCode: session.user.wearablePairingCode,
          deviceId,
          deviceName: 'Playwright Wear OS',
        },
      });
      expect(pairing.status()).toBe(200);
      const paired = await pairing.json();
      deviceToken = paired.deviceToken;
      expect(deviceToken).toBeTruthy();

      socket = new WebSocket(`${apiBaseUrl.replace(/^http/, 'ws')}/wearable/socket`);
      await new Promise<void>((resolveOpen, reject) => {
        const timer = setTimeout(() => reject(new Error('WebSocket did not open.')), 10_000);
        socket?.addEventListener('open', () => {
          clearTimeout(timer);
          resolveOpen();
        }, { once: true });
        socket?.addEventListener('error', () => {
          clearTimeout(timer);
          reject(new Error('WebSocket connection failed.'));
        }, { once: true });
      });
      const authenticated = waitForMessage(socket, 'authenticated');
      socket.send(JSON.stringify({ type: 'authenticate', deviceId, deviceToken }));
      expect((await authenticated).deviceId).toBe(deviceId);

      const [otherDevices] = await connection.execute(
        'SELECT COUNT(*) AS total FROM wearable_devices WHERE user_id = ? AND revoked_at IS NULL AND device_id <> ?',
        [session.user.id, deviceId],
      );
      expect(Number((otherDevices as Array<{ total: number }>)[0]?.total || 0)).toBe(0);

      const notificationPromise = waitForMessage(socket, 'notification');
      const created = await request.post(`${apiBaseUrl}/products`, {
        headers: { Authorization: `Bearer ${session.token}` },
        data: {
          title: `PW-E2E wearable ${deviceId}`,
          description: 'Producto temporal para comprobar entrega WebSocket.',
          category: 'Pruebas',
          price: 4.5,
          vendorPrice: 2.25,
          stock: 3,
          badge: 'Test',
        },
      });
      expect(created.status()).toBe(201);
      const product = await created.json();
      productId = product.id;

      const notification = await notificationPromise;
      expect(notification.notification?.product?.title).toBe(product.title);
      const notificationId = notification.notification?.id;
      expect(notificationId).toBeTruthy();
      socket.send(JSON.stringify({ type: 'ack', id: notificationId }));

      let deliveredCount = 0;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const [rows] = await connection.execute(
          'SELECT COUNT(*) AS total FROM wearable_notification_deliveries WHERE notification_id = ? AND device_id = ?',
          [notificationId, deviceId],
        );
        deliveredCount = Number((rows as Array<{ total: number }>)[0]?.total || 0);
        if (deliveredCount === 1) break;
        await new Promise(resolveDelay => setTimeout(resolveDelay, 250));
      }
      expect(deliveredCount).toBe(1);
    } finally {
      socket?.close();
      try {
        if (deviceId && deviceToken) {
          await request.post(`${apiBaseUrl}/wearable/unpair`, { data: { deviceId, deviceToken } });
        }
      } finally {
        if (productId) {
          await connection.execute(
            'DELETE FROM wearable_notification_deliveries WHERE notification_id IN (SELECT id FROM wearable_notifications WHERE product_id = ?)',
            [productId],
          );
          await connection.execute('DELETE FROM wearable_notifications WHERE product_id = ?', [productId]);
          await connection.execute('DELETE FROM products WHERE id = ?', [productId]);
        }
        if (deviceId) {
          await connection.execute('DELETE FROM wearable_notification_deliveries WHERE device_id = ?', [deviceId]);
          await connection.execute('DELETE FROM wearable_devices WHERE device_id = ?', [deviceId]);
        }
        await connection.end();
      }
    }
  });
});
