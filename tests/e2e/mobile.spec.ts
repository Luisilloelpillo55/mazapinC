import { expect, test } from '@playwright/test';

import { installApiMocks } from './api-mocks';

test.describe('Mazapin Expo mobile web', () => {
  test('renders every public screen and its primary content', async ({ page }) => {
    test.setTimeout(180_000);
    await installApiMocks(page);
    const screens = [
      ['/', 'Hola, Mazapin'],
      ['/catalog', 'Catálogo'],
      ['/cart', 'Tu carrito'],
      ['/account', 'Tu cuenta'],
      ['/more', 'Más opciones'],
      ['/terms', 'Términos y condiciones'],
      ['/contact', 'Hablemos con Mazapin'],
    ];

    for (const [path, title] of screens) {
      await page.goto(path);
      await expect(page.getByText(title, { exact: true }).first(), `${path} should render`).toBeVisible({ timeout: 60_000 });
    }
  });

  test('catalog search filters products and favorite toggles are accessible', async ({ page }) => {
    test.setTimeout(120_000);
    await installApiMocks(page);
    await page.goto('/catalog');

    await expect(page.getByText('Mazapán Clásico', { exact: true }).first()).toBeVisible({ timeout: 60_000 });
    await page.getByPlaceholder('Mazapán clásico…').fill('premium');
    await expect(page.getByText('Mazapán Premium', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Mazapán Clásico', { exact: true })).toHaveCount(0);

    await page.getByPlaceholder('Mazapán clásico…').clear();
    await page.getByRole('button', { name: 'Agregar a favoritos' }).first().click();
    await expect(page.getByRole('button', { name: 'Quitar de favoritos' })).toBeVisible();
  });

  test('admin can sign in, open protected views, and submit a product form', async ({ page }) => {
    await installApiMocks(page, { role: 'admin' });
    await page.goto('/account');
    await page.getByPlaceholder('tu@correo.com').fill('admin@mazapin.com');
    await page.getByPlaceholder('Al menos 6 caracteres').fill('admin123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Mi cuenta', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('mazapin.accessToken'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('mazapin.user'))).toBeNull();

    await page.goto('/dashboard');
    await expect(page.getByText('Dashboard', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Facturación total')).toBeVisible();

    await page.goto('/admin');
    await expect(page.getByText('Crear nuevo producto', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByText(/Completa los campos obligatorios/)).toBeVisible();

    await page.getByPlaceholder('Mazapán de chocolate').fill('Producto Playwright');
    await page.getByPlaceholder('Especiales').fill('Pruebas');
    await page.getByPlaceholder('Describe el producto').fill('Producto temporal de prueba UI');
    await page.getByPlaceholder('3.50').fill('4.25');
    await page.getByPlaceholder('1.65').fill('2.10');
    await page.getByPlaceholder('25').fill('8');
    await page.getByRole('button', { name: 'Crear producto' }).click();
    await expect(page.getByText('Producto creado correctamente.')).toBeVisible();
  });

  test('protected pages explain access requirements to unauthenticated users', async ({ page }) => {
    await installApiMocks(page);
    await page.goto('/admin');
    await expect(page.getByText(/Inicia sesión con una cuenta administradora/)).toBeVisible();
    await page.goto('/vendor');
    await expect(page.getByText(/Inicia sesión con una cuenta de proveedor/)).toBeVisible();
  });

  test('shows a controlled message when the catalogue API is unavailable', async ({ page }) => {
    await installApiMocks(page, { failProducts: true });
    await page.goto('/');
    await expect(page.getByText('API de prueba no disponible.')).toBeVisible();
  });
});