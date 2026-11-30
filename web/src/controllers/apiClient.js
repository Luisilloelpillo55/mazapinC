import { getAuthHeaders } from './authClient';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:4000/api';

export async function fetchProducts() {
  const response = await fetch(`${API_BASE_URL}/products`);
  if (!response.ok) {
    throw new Error(`Error al cargar productos: ${response.status}`);
  }
  return response.json();
}

export async function fetchOrders() {
  const response = await fetch(`${API_BASE_URL}/orders`);
  if (!response.ok) {
    throw new Error(`Error al cargar pedidos: ${response.status}`);
  }
  return response.json();
}

export async function createOrder(order) {
  const response = await fetch(`${API_BASE_URL}/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders()
    },
    body: JSON.stringify(order)
  });
  if (!response.ok) {
    throw new Error(`Error al crear orden: ${response.status}`);
  }
  return response.json();
}

export async function createProduct(product) {
  const response = await fetch(`${API_BASE_URL}/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders()
    },
    body: JSON.stringify(product)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Error al crear producto: ${response.status}`);
  }
  return response.json();
}

export async function searchProductsWeb(query) {
  const searchTerm = encodeURIComponent((query || '').trim());
  const response = await fetch(`${API_BASE_URL}/search?q=${searchTerm}`);
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Error al buscar en la web: ${response.status}`);
  }
  return response.json();
}

export async function fetchSalesReport() {
  const response = await fetch(`${API_BASE_URL}/reports/sales`);
  if (!response.ok) {
    throw new Error(`Error al cargar informe de ventas: ${response.status}`);
  }
  return response.json();
}

export async function fetchStatus() {
  const response = await fetch(`${API_BASE_URL}/status`);
  if (!response.ok) {
    throw new Error(`Error al verificar estado: ${response.status}`);
  }
  return response.json();
}

export async function fetchWearableStatus() {
  const response = await fetch(`${API_BASE_URL}/wearable/status`);
  if (!response.ok) {
    throw new Error(`Error al cargar estado de wearable: ${response.status}`);
  }
  return response.json();
}

export async function sendWearableAction(action) {
  const response = await fetch(`${API_BASE_URL}/wearable/interaction`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action })
  });
  if (!response.ok) {
    throw new Error(`Error al enviar acción al wearable: ${response.status}`);
  }
  return response.json();
}
