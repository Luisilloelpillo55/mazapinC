import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { usePathname, useRouter } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { ApiError, api, getAccessToken, readStoredValue, removeStoredValue, restoreAccessToken, setAccessToken, STORAGE_KEYS, storeValue } from '@/lib/api';
import type {
  CartItem,
  Order,
  Product,
  SalesReportRow,
  SessionResponse,
  SystemStatus,
  User,
  UserRole,
  WearableStatus,
} from '@/lib/types';

interface AppContextValue {
  products: Product[];
  orders: Order[];
  cart: CartItem[];
  users: User[];
  user: User | null;
  favorites: string[];
  salesReport: SalesReportRow[];
  systemStatus: SystemStatus | null;
  wearableStatus: WearableStatus | null;
  online: boolean;
  loading: boolean;
  error: string | null;
  eventMessage: string | null;
  cartTotal: number;
  reservedCount: number;
  refresh: () => Promise<void>;
  refreshProducts: () => Promise<Product[]>;
  refreshCart: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  refreshUsers: () => Promise<void>;
  refreshSalesReport: () => Promise<void>;
  refreshWearableStatus: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role: 'customer' | 'vendor') => Promise<void>;
  logout: () => Promise<void>;
  addToCart: (productId: string, quantity: number) => Promise<void>;
  reserveProduct: (productId: string, quantity: number) => Promise<void>;
  updateCartQuantity: (item: CartItem, quantity: number) => Promise<void>;
  removeFromCart: (id: string) => Promise<void>;
  reserveItem: (id: string) => Promise<void>;
  unreserveItem: (id: string) => Promise<void>;
  checkout: () => Promise<Order[]>;
  createOrder: (payload: Omit<Order, 'id' | 'date'>) => Promise<void>;
  createProduct: (product: Omit<Product, 'id'>) => Promise<void>;
  updateUser: (id: string, payload: Partial<Pick<User, 'status' | 'role'>>) => Promise<void>;
  regenerateWearableCode: () => Promise<string>;
  pairWearable: (code: string) => Promise<void>;
  unpairWearable: () => Promise<void>;
  sendWearableAction: (action: string) => Promise<void>;
  searchWeb: (query: string) => ReturnType<typeof api.search>;
  toggleFavorite: (productId: string) => Promise<void>;
  clearError: () => void;
  clearEventMessage: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const POLL_INTERVAL_MS = 5000;

export function AppProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const pathname = usePathname();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [salesReport, setSalesReport] = useState<SalesReportRow[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [wearableStatus, setWearableStatus] = useState<WearableStatus | null>(null);
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [eventMessage, setEventMessage] = useState<string | null>(null);
  const knownProductIds = useRef<Set<string>>(new Set());

  const setCurrentUser = useCallback(async (nextUser: User | null) => {
    setUser(nextUser);
    await removeStoredValue(STORAGE_KEYS.user);
  }, []);

  const refreshProducts = useCallback(async () => {
    const result = await api.products();
    const nextIds = new Set(result.map(product => product.id));
    if (knownProductIds.current.size) {
      const addedProduct = result.find(product => !knownProductIds.current.has(product.id));
      if (addedProduct) setEventMessage(`Nuevo producto disponible: ${addedProduct.title}`);
    }
    knownProductIds.current = nextIds;
    setSystemStatus(current => current ? { ...current, productCount: result.length } : current);
    setProducts(result);
    await storeValue(STORAGE_KEYS.products, result);
    return result;
  }, []);

  const refreshCart = useCallback(async () => {
    if (!user || !getAccessToken()) return;
    setCart(await api.cart());
  }, [user]);

  const refreshOrders = useCallback(async () => {
    if (!user || !getAccessToken()) return;
    setOrders(await api.orders());
  }, [user]);

  const refreshUsers = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setUsers(await api.users());
  }, [user]);

  const refreshSalesReport = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setSalesReport(await api.salesReport());
  }, [user]);

  const refreshWearableStatus = useCallback(async () => {
    setWearableStatus(await api.wearableStatus());
  }, []);

  const refreshSystemStatus = useCallback(async () => {
    setSystemStatus(await api.status());
  }, []);

  const loadAccountData = useCallback(async (account: User) => {
    const results = await Promise.allSettled([
      api.orders(),
      api.cart(),
      account.role === 'admin' ? api.users() : Promise.resolve([] as User[]),
      account.role === 'admin' ? api.salesReport() : Promise.resolve([] as SalesReportRow[]),
    ]);
    if (results[0].status === 'fulfilled') setOrders(results[0].value);
    if (results[1].status === 'fulfilled') setCart(results[1].value);
    if (account.role === 'admin' && results[2].status === 'fulfilled') setUsers(results[2].value);
    if (account.role === 'admin' && results[3].status === 'fulfilled') setSalesReport(results[3].value);
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') {
      setError(failed.reason instanceof Error ? failed.reason.message : 'No se pudieron cargar todos los datos de la cuenta.');
    }
  }, []);

  const refresh = useCallback(async () => {
    const tasks: Promise<unknown>[] = [refreshProducts(), refreshSystemStatus(), refreshWearableStatus()];
    if (user && getAccessToken()) {
      tasks.push(api.cart().then(setCart), api.orders().then(setOrders));
      if (user.role === 'admin') {
        tasks.push(api.users().then(setUsers), api.salesReport().then(setSalesReport));
      }
    }
    const results = await Promise.allSettled(tasks);
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') {
      setError(failed.reason instanceof Error ? failed.reason.message : 'No se pudieron actualizar los datos.');
    } else {
      setError(null);
    }
  }, [refreshProducts, refreshSystemStatus, refreshWearableStatus, user]);

  useEffect(() => {
    let mounted = true;
    const hydrate = async () => {
      try {
        const [cachedProducts, cachedFavorites] = await Promise.all([
          readStoredValue<Product[]>(STORAGE_KEYS.products, []),
          readStoredValue<string[]>(STORAGE_KEYS.wishlist, []),
        ]);
        await removeStoredValue(STORAGE_KEYS.user);
        if (!mounted) return;
        setProducts(cachedProducts);
        knownProductIds.current = new Set(cachedProducts.map(product => product.id));
        setFavorites(cachedFavorites);

        const token = await restoreAccessToken();
        if (token || Platform.OS === 'web') {
          const refreshed = await api.refreshSession();
          if (refreshed || (Platform.OS !== 'web' && token)) {
            try {
              const currentUser = await api.me();
              if (mounted) {
                await setCurrentUser(currentUser.user);
                await loadAccountData(currentUser.user);
              }
            } catch (validationError) {
              if (validationError instanceof ApiError && validationError.status === 401) {
                await setAccessToken(null);
                if (mounted) await setCurrentUser(null);
              } else if (mounted) {
                setError(validationError instanceof Error ? validationError.message : 'No se pudo validar la sesión.');
              }
            }
          } else if (mounted) {
            await setCurrentUser(null);
          }
        }

        const results = await Promise.allSettled([
          refreshProducts(),
          api.status().then(setSystemStatus),
          api.wearableStatus().then(setWearableStatus),
        ]);
        const failed = results.find(result => result.status === 'rejected');
        if (failed?.status === 'rejected' && mounted) {
          setError(failed.reason instanceof Error ? failed.reason.message : 'No se pudo conectar con el backend.');
        }
      } catch (hydrateError) {
        if (mounted) setError(hydrateError instanceof Error ? hydrateError.message : 'No se pudo iniciar la aplicación.');
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };
    void hydrate();
    return () => {
      mounted = false;
    };
  }, [loadAccountData, refreshProducts, setCurrentUser]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      setOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!online || loading) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      await refresh();
      if (!active) return;
      timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    };
    timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [online, loading, refresh]);

  useEffect(() => {
    const onAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') void refresh();
    };
    const subscription = AppState.addEventListener('change', onAppState);
    return () => subscription.remove();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const session: SessionResponse = await api.login(email.trim(), password);
    await setAccessToken(session.token);
    await setCurrentUser(session.user);
    setError(null);
    await loadAccountData(session.user);
    router.replace('/');
  }, [loadAccountData, router, setCurrentUser]);

  const register = useCallback(async (name: string, email: string, password: string, role: 'customer' | 'vendor') => {
    const normalizedEmail = email.trim();
    if (!name.trim() || name.trim().length > 190 || normalizedEmail.length > 190
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || password.length < 6) {
      throw new Error('Ingresa un nombre, un correo válido y una contraseña de al menos 6 caracteres.');
    }
    const session = await api.register(name.trim(), normalizedEmail, password, role);
    await setAccessToken(session.token);
    await setCurrentUser(session.user);
    setError(null);
    await loadAccountData(session.user);
    router.replace('/');
  }, [loadAccountData, router, setCurrentUser]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
      if (user) await api.unpairWearable(user.id);
    } finally {
      await setAccessToken(null);
      await setCurrentUser(null);
      await removeStoredValue(STORAGE_KEYS.wishlist);
      setFavorites([]);
      setOrders([]);
      setCart([]);
      setUsers([]);
      setSalesReport([]);
      setWearableStatus(null);
      router.replace('/account');
    }
  }, [router, setCurrentUser, user]);

  const addToCart = useCallback(async (productId: string, quantity: number) => {
    if (!user) {
      router.push('/account');
      throw new Error('Inicia sesión antes de agregar productos al carrito.');
    }
    if (user.role === 'admin') throw new Error('Las cuentas administradoras no pueden crear pedidos.');
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error('La cantidad debe ser al menos 1.');
    await api.addCartItem(productId, quantity);
    await Promise.all([refreshCart(), refreshProducts()]);
  }, [refreshCart, refreshProducts, router, user]);

  const reserveProduct = useCallback(async (productId: string, quantity: number) => {
    if (!user) {
      router.push('/account');
      throw new Error('Inicia sesión antes de reservar productos.');
    }
    if (user.role === 'admin') throw new Error('Las cuentas administradoras no pueden crear reservas.');
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error('La cantidad de reserva debe ser al menos 1.');
    const existingItem = cart.find(item => item.productId === productId);
    if (existingItem?.reserved) throw new Error('Este producto ya está apartado. Cancela el apartado antes de hacer una nueva reserva.');
    const result = await api.addCartItem(productId, quantity, 'web');
    await api.reserveCartItem(result.item.id);
    await Promise.all([refreshCart(), refreshOrders(), refreshProducts(), refreshSystemStatus()]);
  }, [cart, refreshCart, refreshOrders, refreshProducts, refreshSystemStatus, router, user]);

  const updateCartQuantity = useCallback(async (item: CartItem, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error('La cantidad debe ser al menos 1; elimina el producto si ya no lo necesitas.');
    }
    await api.updateCartItem(item.id, { quantity });
    await refreshCart();
  }, [refreshCart]);

  const removeFromCart = useCallback(async (id: string) => {
    await api.deleteCartItem(id);
    await refreshCart();
  }, [refreshCart]);

  const reserveItem = useCallback(async (id: string) => {
    await api.reserveCartItem(id);
    await Promise.all([refreshCart(), refreshOrders(), refreshProducts(), refreshSystemStatus()]);
  }, [refreshCart, refreshOrders, refreshProducts, refreshSystemStatus]);

  const unreserveItem = useCallback(async (id: string) => {
    await api.unreserveCartItem(id);
    await Promise.all([refreshCart(), refreshOrders(), refreshProducts(), refreshSystemStatus()]);
  }, [refreshCart, refreshOrders, refreshProducts, refreshSystemStatus]);

  const checkout = useCallback(async () => {
    const result = await api.checkout();
    await Promise.all([refreshCart(), refreshOrders(), refreshProducts(), refreshSystemStatus()]);
    return result.purchased;
  }, [refreshCart, refreshOrders, refreshProducts, refreshSystemStatus]);

  const createOrder = useCallback(async (payload: Omit<Order, 'id' | 'date'>) => {
    await api.createOrder(payload);
    await Promise.all([refreshOrders(), refreshProducts(), refreshSystemStatus()]);
  }, [refreshOrders, refreshProducts, refreshSystemStatus]);

  const createProduct = useCallback(async (product: Omit<Product, 'id'>) => {
    if (user?.role !== 'admin') throw new Error('Solo una cuenta administradora puede crear productos.');
    await api.createProduct(product);
    await refreshProducts();
    try {
      await refreshSystemStatus();
    } catch {
      setError('El producto se creó, pero no se pudo actualizar el estado del sistema.');
    }
  }, [refreshProducts, refreshSystemStatus, user]);

  const updateUser = useCallback(async (id: string, payload: Partial<Pick<User, 'status' | 'role'>>) => {
    if (user?.role !== 'admin') throw new Error('No tienes permisos para modificar usuarios.');
    await api.updateUser(id, payload);
    await refreshUsers();
  }, [refreshUsers, user]);

  const regenerateWearableCode = useCallback(async () => {
    if (!user) throw new Error('Inicia sesión para generar un código de wearable.');
    const result = await api.regenerateWearableCode(user.id);
    await setCurrentUser(result.user);
    return result.pairingCode;
  }, [setCurrentUser, user]);

  const pairWearable = useCallback(async (code: string) => {
    if (!user) throw new Error('Inicia sesión para sincronizar un wearable.');
    await api.pairWearable(code, user.id);
    await refreshWearableStatus();
  }, [refreshWearableStatus, user]);

  const unpairWearable = useCallback(async () => {
    if (!user) throw new Error('Inicia sesión para desconectar el wearable.');
    await api.unpairWearable(user.id);
    await refreshWearableStatus();
  }, [refreshWearableStatus, user]);

  const sendWearableAction = useCallback(async (action: string) => {
    await api.wearableInteraction(action);
    await refreshWearableStatus();
  }, [refreshWearableStatus]);

  const searchWeb = useCallback((query: string) => api.search(query), []);

  const toggleFavorite = useCallback(async (productId: string) => {
    const next = favorites.includes(productId)
      ? favorites.filter(id => id !== productId)
      : [...favorites, productId];
    setFavorites(next);
    await storeValue(STORAGE_KEYS.wishlist, next);
  }, [favorites]);

  const clearError = useCallback(() => setError(null), []);
  const clearEventMessage = useCallback(() => setEventMessage(null), []);

  const value = useMemo<AppContextValue>(() => ({
    products,
    orders,
    cart,
    users,
    user,
    favorites,
    salesReport,
    systemStatus,
    wearableStatus,
    online,
    loading,
    error,
    eventMessage,
    cartTotal: cart.reduce((total, item) => total + Number(item.price) * item.quantity, 0),
    reservedCount: cart.filter(item => item.reserved).reduce((total, item) => total + item.quantity, 0),
    refresh,
    refreshProducts,
    refreshCart,
    refreshOrders,
    refreshUsers,
    refreshSalesReport,
    refreshWearableStatus,
    login,
    register,
    logout,
    addToCart,
    reserveProduct,
    updateCartQuantity,
    removeFromCart,
    reserveItem,
    unreserveItem,
    checkout,
    createOrder,
    createProduct,
    updateUser,
    regenerateWearableCode,
    pairWearable,
    unpairWearable,
    sendWearableAction,
    searchWeb,
    toggleFavorite,
    clearError,
    clearEventMessage,
  }), [
    addToCart, cart, checkout, clearError, clearEventMessage, createOrder, createProduct, error,
    eventMessage, favorites, loading,
    login, logout, online, orders, pairWearable, products, refresh, refreshCart, refreshOrders,
    refreshProducts, refreshSalesReport, refreshUsers, refreshWearableStatus, regenerateWearableCode,
    register, removeFromCart, reserveItem, reserveProduct, salesReport, searchWeb, sendWearableAction,
    systemStatus, toggleFavorite, unpairWearable, unreserveItem, updateCartQuantity, updateUser,
    user, users, wearableStatus,
  ]);

  useEffect(() => {
    if (!user) return;
    const isAdminRoute = pathname === '/admin' || pathname === '/dashboard';
    const isVendorRoute = pathname === '/vendor';
    if (isAdminRoute && user.role !== 'admin') router.replace('/account');
    if (isVendorRoute && user.role !== 'vendor') router.replace('/account');
  }, [pathname, router, user]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp debe usarse dentro de AppProvider.');
  return context;
}

export type { UserRole };
