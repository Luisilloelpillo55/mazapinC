import { expect, test } from '@playwright/test';

import { installApiMocks } from './api-mocks';

test.describe('Mazapin legacy web application', () => {
  test('public navigation opens home, catalogue and account views', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Compra tus mazapanes favoritos/ })).toBeVisible();

    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.getByRole('menuitem', { name: 'Catálogo' }).click();
    await expect(page.getByRole('heading', { name: /Elige mazapanes/ })).toBeVisible();

    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.getByRole('menuitem', { name: 'Cuenta' }).click();
    await expect(page.getByRole('heading', { name: 'Acceso seguro y perfil profesional' })).toBeVisible();
  });

  test('admin session opens dashboard and creates products with the access token', async ({ page }) => {
    await installApiMocks(page, { role: 'admin' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.getByRole('menuitem', { name: 'Cuenta' }).click();
    await page.getByLabel('Correo electrónico').fill('admin@mazapin.com');
    await page.getByLabel('Contraseña', { exact: true }).first().fill('admin123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Bienvenido, Administrador Demo')).toBeVisible();

    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.getByRole('menuitem', { name: 'Dashboard' }).click();
    await expect(page.getByRole('heading', { name: 'Control SA moderno y analítica rápida' })).toBeVisible();

    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.getByRole('menuitem', { name: 'Usuarios' }).click();
    await page.getByLabel('Título').fill('Producto web Playwright');
    await page.getByLabel('Categoría').fill('Pruebas');
    await page.getByLabel('Descripción').fill('Producto temporal de prueba automatizada');
    await page.getByLabel('Precio cliente').fill('4.50');
    await page.getByLabel('Precio proveedor').fill('2.25');
    await page.getByLabel('Stock').fill('6');

    let authorizationHeader = '';
    page.on('request', request => {
      if (request.url().endsWith('/api/products') && request.method() === 'POST') {
        authorizationHeader = request.headers().authorization || '';
      }
    });
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByText('Producto creado correctamente.')).toBeVisible();
    await expect.poll(() => authorizationHeader).toBe('Bearer playwright-access-token');
  });

  test('PWA manifest and service worker assets are served', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/');
    const manifestResponse = await page.request.get('/manifest.json');
    expect(manifestResponse.status()).toBe(200);
    const manifest = await manifestResponse.json();
    expect(manifest.name).toContain('Mazapin');

    const workerResponse = await page.request.get('/service-worker.js');
    expect(workerResponse.status()).toBe(200);
  });
});
