import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type {
  CartItem,
  Order,
  Product,
  SalesReportRow,
  SearchResponse,
  SessionResponse,
  SystemStatus,
  User,
  WearableStatus,
} from './types';

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
if (
  Platform.OS !== 'web'
  && process.env.NODE_ENV === 'production'
  && !configuredApiUrl?.startsWith('https://')
) {
  throw new Error('Configura EXPO_PUBLIC_API_URL con HTTPS para las compilaciones móviles de producción.');
}
const API_REQUEST_TIMEOUT_MS = 10_000;
const expoHost = Constants.expoConfig?.hostUri?.split(':')[0];
const defaultHost = Device.isDevice && expoHost
  ? expoHost
  : Platform.OS === 'android'
    ? '10.0.2.2'
    : 'localhost';
export const API_BASE_URL = (configuredApiUrl || `http://${defaultHost}:4000/api`).replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'mazapin.accessToken';

let accessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function restoreAccessToken() {
  if (Platform.OS === 'web') {
    accessToken = null;
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  }

  accessToken = null;
  const secureToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
  if (secureToken) {
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    accessToken = secureToken;
    return accessToken;
  }

  const legacyToken = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
  if (legacyToken) {
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, legacyToken);
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  accessToken = legacyToken;
  return accessToken;
}

export function getAccessToken() {
  return accessToken;
}

export async function setAccessToken(token: string | null) {
  const isNative = Platform.OS !== 'web';
  if (!token) accessToken = null;
  if (token && isNative) {
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, token);
  } else if (!token && isNative) {
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
  }
  await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
  accessToken = token;
}

async function readResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!response.ok) {
    const errorBody = body as { error?: string; message?: string } | null;
    throw new ApiError(errorBody?.error || errorBody?.message || `La solicitud falló (${response.status}).`, response.status);
  }
  return body as T;
}

function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);
      try {
        let response: Response;
        try {
          response = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
            signal: controller.signal,
          });
        } catch {
          return false;
        }
        if (!response.ok) return false;
        const session = await readResponse<SessionResponse>(response);
        await setAccessToken(session.token);
        return true;
      } finally {
        clearTimeout(timeout);
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  authenticated = false,
  retryAfterRefresh = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (authenticated && accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  const controller = new AbortController();
  const callerSignal = init.signal;
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  if (callerSignal?.aborted) {
    controller.abort();
  } else {
    callerSignal?.addEventListener('abort', abortFromCaller, { once: true });
  }
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, API_REQUEST_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        headers,
        credentials: 'include',
        signal: controller.signal,
      });
    } catch {
      if (timedOut) {
        throw new Error('El servidor tardó demasiado en responder. Inténtalo de nuevo cuando se restablezca la conexión.');
      }
      throw new Error(`No se pudo conectar con el servidor (${API_BASE_URL}). Verifica la red y la URL de la API.`);
    }

    if (response.status === 401 && authenticated && retryAfterRefresh) {
      const refreshed = await refreshAccessToken();
      if (timedOut) {
        throw new Error('El servidor tardó demasiado en responder. Inténtalo de nuevo cuando se restablezca la conexión.');
      }
      if (refreshed) return await request<T>(path, init, true, false);
    }
    try {
      return await readResponse<T>(response);
    } catch (error) {
      if (timedOut) {
        throw new Error('El servidor tardó demasiado en responder. Inténtalo de nuevo cuando se restablezca la conexión.');
      }
      throw error;
    }
  } finally {
    clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', abortFromCaller);
  }
}

function jsonBody(value: unknown) {
  return JSON.stringify(value);
}

export const api = {
  login: (email: string, password: string) =>
    request<SessionResponse>('/auth/login', { method: 'POST', body: jsonBody({ email, password }) }),
  register: (name: string, email: string, password: string, role: 'customer' | 'vendor') =>
    request<SessionResponse>('/auth/register', {
      method: 'POST',
      body: jsonBody({ name, email, password, role }),
    }),
  refreshSession: () => refreshAccessToken(),
  me: () => request<{ user: User }>('/auth/me', {}, true),
  logout: () => request<{ success: boolean }>('/auth/logout', { method: 'POST' }),
  products: () => request<Product[]>('/products'),
  search: (query: string) =>
    request<SearchResponse>(`/search?q=${encodeURIComponent(query.trim())}`),
  status: () => request<SystemStatus>('/status'),
  orders: () => request<Order[]>('/orders', {}, true),
  createOrder: (payload: Omit<Order, 'id' | 'date'>) =>
    request<{ order: Order }>('/orders', { method: 'POST', body: jsonBody(payload) }, true),
  cart: () => request<CartItem[]>('/cart', {}, true),
  addCartItem: (productId: string, quantity: number, source = 'web') =>
    request<{ item: CartItem }>('/cart', {
      method: 'POST',
      body: jsonBody({ productId, quantity, source }),
    }, true),
  updateCartItem: (id: string, payload: { quantity?: number; reserved?: boolean }) =>
    request<{ item: CartItem }>(`/cart/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: jsonBody(payload),
    }, true),
  deleteCartItem: (id: string) =>
    request<{ success: boolean }>(`/cart/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),
  reserveCartItem: (id: string) =>
    request<{ item: CartItem }>(`/cart/${encodeURIComponent(id)}/reserve`, { method: 'POST' }, true),
  unreserveCartItem: (id: string) =>
    request<{ item: CartItem }>(`/cart/${encodeURIComponent(id)}/unreserve`, { method: 'POST' }, true),
  checkout: () => request<{ success: boolean; purchased: Order[] }>('/cart/checkout', { method: 'POST' }, true),
  users: () => request<User[]>('/users', {}, true),
  updateUser: (id: string, payload: Partial<Pick<User, 'status' | 'role'>>) =>
    request<User>(`/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: jsonBody(payload) }, true),
  salesReport: () => request<SalesReportRow[]>('/reports/sales', {}, true),
  wearableStatus: () => request<WearableStatus>('/wearable/status'),
  pairWearable: (pairingCode: string, userId?: string) =>
    request<{ success: boolean; token?: string; message: string }>('/wearable/pair', {
      method: 'POST',
      body: jsonBody({ pairingCode, userId }),
    }),
  unpairWearable: (userId?: string) =>
    request<{ success: boolean; message: string }>('/wearable/unpair', {
      method: 'POST',
      body: jsonBody({ userId }),
    }),
  wearableInteraction: (action: string) =>
    request<{ success: boolean; message: string }>('/wearable/interaction', {
      method: 'POST',
      body: jsonBody({ action }),
    }),
  regenerateWearableCode: (userId: string) =>
    request<{ success: boolean; user: User; pairingCode: string }>(
      `/users/${encodeURIComponent(userId)}/wearable-code`,
      { method: 'POST' },
      true,
    ),
  createProduct: (product: Omit<Product, 'id'>) =>
    request<Product>('/products', { method: 'POST', body: jsonBody(product) }, true),
};

export async function readStoredValue<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    await AsyncStorage.removeItem(key);
    return fallback;
  }
}

export async function storeValue(key: string, value: unknown) {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function removeStoredValue(key: string) {
  await AsyncStorage.removeItem(key);
}

export const STORAGE_KEYS = {
  products: 'mazapin.products',
  user: 'mazapin.user',
  wishlist: 'mazapin.wishlist',
} as const;
