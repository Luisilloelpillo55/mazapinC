const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:4000/api';
let accessToken = null;

function getAuthHeaders() {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export { getAuthHeaders };

function saveAccessToken(token) {
  accessToken = token;
}

export async function authRegister(payload) {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Registro fallido: ${response.status}`);
  }
  const data = await response.json();
  if (data.token) {
    saveAccessToken(data.token);
  }
  return data;
}

export async function authLogin(payload) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Login fallido: ${response.status}`);
  }
  const data = await response.json();
  if (data.token) {
    saveAccessToken(data.token);
  }
  return data;
}

export async function authRefresh() {
  const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include'
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Refresh fallido: ${response.status}`);
  }
  const data = await response.json();
  if (data.token) {
    saveAccessToken(data.token);
  }
  return data;
}

export async function authLogout() {
  const response = await fetch(`${API_BASE_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include'
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Logout fallido: ${response.status}`);
  }
  accessToken = null;
  return response.json();
}

export async function fetchOrdersAuth() {
  const response = await fetch(`${API_BASE_URL}/orders`, {
    headers: { ...getAuthHeaders() },
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error(`No se pudieron cargar pedidos: ${response.status}`);
  }
  return response.json();
}

export async function createOrderAuth(payload) {
  const response = await fetch(`${API_BASE_URL}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    credentials: 'include',
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`No se pudo crear pedido: ${response.status}`);
  }
  return response.json();
}

export async function fetchCartAuth() {
  const response = await fetch(`${API_BASE_URL}/cart`, {
    headers: { ...getAuthHeaders() },
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error(`No se pudo cargar el carrito: ${response.status}`);
  }
  return response.json();
}

export async function createCartItemAuth(payload) {
  const response = await fetch(`${API_BASE_URL}/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    credentials: 'include',
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`No se pudo agregar al carrito: ${response.status}`);
  }
  return response.json();
}

export async function updateCartItemAuth(id, payload) {
  const response = await fetch(`${API_BASE_URL}/cart/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    credentials: 'include',
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`No se pudo actualizar el carrito: ${response.status}`);
  }
  return response.json();
}

export async function removeCartItemAuth(id) {
  const response = await fetch(`${API_BASE_URL}/cart/${id}`, {
    method: 'DELETE',
    headers: { ...getAuthHeaders() },
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error(`No se pudo eliminar el artículo del carrito: ${response.status}`);
  }
  return response.json();
}

export async function reserveCartItemAuth(id) {
  const response = await fetch(`${API_BASE_URL}/cart/${id}/reserve`, {
    method: 'POST',
    headers: { ...getAuthHeaders() },
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error(`No se pudo reservar el artículo: ${response.status}`);
  }
  return response.json();
}

export async function unreserveCartItemAuth(id) {
  const response = await fetch(`${API_BASE_URL}/cart/${id}/unreserve`, {
    method: 'POST',
    headers: { ...getAuthHeaders() },
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error(`No se pudo quitar el apartado: ${response.status}`);
  }
  return response.json();
}

export async function checkoutCartAuth() {
  const response = await fetch(`${API_BASE_URL}/cart/checkout`, {
    method: 'POST',
    headers: { ...getAuthHeaders() },
    credentials: 'include'
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `No se pudo procesar la compra: ${response.status}`);
  }
  return response.json();
}

export async function fetchUsersAuth() {
  const response = await fetch(`${API_BASE_URL}/users`, {
    headers: { ...getAuthHeaders() },
    credentials: 'include'
  });
  if (!response.ok) {
    throw new Error(`No se pudieron cargar usuarios: ${response.status}`);
  }
  return response.json();
}

export async function updateUserAuth(id, payload) {
  const response = await fetch(`${API_BASE_URL}/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    credentials: 'include',
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`No se pudo actualizar usuario: ${response.status}`);
  }
  return response.json();
}
