import { Product } from '../models/productModel';
import { User } from '../models/userModel';
import { Order } from '../models/orderModel';
import { fetchProducts, fetchStatus, fetchWearableStatus, createProduct, searchProductsWeb } from './apiClient';
import {
  authLogin,
  authRegister,
  authRefresh,
  authLogout,
  fetchOrdersAuth,
  createOrderAuth,
  fetchUsersAuth,
  updateUserAuth,
  fetchCartAuth,
  createCartItemAuth,
  updateCartItemAuth,
  removeCartItemAuth,
  reserveCartItemAuth,
  unreserveCartItemAuth,
  checkoutCartAuth
} from './authClient';
import { unpairWearable } from './wearableClient.js';

export class AppController {
  constructor() {
    this.state = {
      products: [],
      orders: [],
      users: [],
      currentUser: null,
      accessToken: null,
      selectedProduct: null,
      searchTerm: '',
      selectedCategory: 'all',
      connectedWidgets: 0,
      wearableStatus: null,
      watchAuth: { authenticated: false, expires: null },
      watchPinHash: null,
      cartItems: [],
      wishlist: [],
      webSearchResults: [],
      webSearchQuery: '',
      statusSummary: { productCount: 0, orderCount: 0, totalRevenue: 0 }
    };
    this._eventSource = null;
    this._onStateChanged = null;
    this._cartPoller = null;
  }

  startCartPolling() {
    this.stopCartPolling();
    if (!this.state.currentUser) return;
    this._cartPoller = setInterval(async () => {
      try {
        await this.loadBackendCart();
        await this.loadProducts();
        this.notifyStateChanged();
      } catch (e) {
        console.warn('Cart polling failed:', e);
      }
    }, 5000);
  }

  stopCartPolling() {
    if (this._cartPoller) {
      clearInterval(this._cartPoller);
      this._cartPoller = null;
    }
  }

  setStateChangedHandler(handler) {
    this._onStateChanged = typeof handler === 'function' ? handler : null;
  }

  notifyStateChanged() {
    if (typeof this._onStateChanged === 'function') {
      this._onStateChanged();
    }
  }

  async init() {
    this.loadStorage();
    await this.loadProducts();
    await this.refreshSession();
    await this.loadStatus();
    await this.connectWearable();
    // start real-time events connection if session present
    if (this.state.accessToken) {
      this.setupEventSource();
    }
    if (this.state.currentUser) {
      await this.loadBackendOrders();
      await this.loadBackendCart();
      if (this.isAdmin()) {
        await this.refreshUsers();
      }
    }
  }

  loadStorage() {
    localStorage.removeItem('mazapin-watch-pin');
    const wishlistJson = localStorage.getItem('mazapin_wishlist');
    this.state.wishlist = wishlistJson ? JSON.parse(wishlistJson) : [];
  }

  saveWishlist() {
    localStorage.setItem('mazapin_wishlist', JSON.stringify(this.state.wishlist));
  }

  toggleWishlist(productId) {
    const exists = this.state.wishlist.includes(productId);
    if (exists) {
      this.state.wishlist = this.state.wishlist.filter(id => id !== productId);
    } else {
      this.state.wishlist = [...this.state.wishlist, productId];
    }
    this.saveWishlist();
  }

  getWishlistProducts() {
    return this.state.products.filter(product => this.state.wishlist.includes(product.id));
  }

  isWishlisted(productId) {
    return this.state.wishlist.includes(productId);
  }

  async loadProducts() {
    try {
      const products = await fetchProducts();
      this.state.products = products.map(item => new Product(item));
      this.state.selectedProduct = this.state.products[0] || null;
      this.notifyStateChanged();
    } catch (error) {
      console.warn('No se pudieron cargar productos:', error);
      this.state.products = [];
      this.state.selectedProduct = null;
      this.notifyStateChanged();
    }
  }

  async loadStatus() {
    try {
      const summary = await fetchStatus();
      this.state.statusSummary = summary;
      this.notifyStateChanged();
    } catch (error) {
      console.warn('No se pudo cargar el resumen del backend:', error);
      this.state.statusSummary = {
        productCount: this.state.products.length,
        orderCount: this.state.orders.length,
        totalRevenue: this.getSalesTotal()
      };
      this.notifyStateChanged();
    }
  }

  async refreshSession() {
    try {
      const response = await authRefresh();
      if (response && response.token && response.user) {
        this.state.currentUser = new User({ ...response.user, token: response.token });
        this.state.accessToken = response.token;
        await this.loadBackendCart();
        this.setupEventSource();
        this.startCartPolling();
        this.notifyStateChanged();
      }
    } catch (error) {
      this.state.currentUser = null;
      this.state.accessToken = null;
      this.notifyStateChanged();
    }
  }

  async loadBackendOrders() {
    if (!this.state.currentUser) return;
    try {
      const orders = await fetchOrdersAuth();
      this.state.orders = orders.map(order => new Order(order));
    } catch (error) {
      console.warn('No se pudieron cargar los pedidos del backend:', error);
      this.state.orders = [];
    }
  }

  async loadBackendCart() {
    if (!this.state.currentUser) return;
    try {
      const cartItems = await fetchCartAuth();
      this.state.cartItems = Array.isArray(cartItems) ? cartItems : [];
      this.notifyStateChanged();
    } catch (error) {
      console.warn('No se pudo cargar el carrito del backend:', error);
      this.state.cartItems = [];
      this.notifyStateChanged();
    }
  }

  async refreshUsers() {
    try {
      const response = await fetchUsersAuth();
      if (Array.isArray(response)) {
        this.state.users = response.map(user => new User(user));
      }
    } catch (error) {
      console.warn('No se pudieron actualizar usuarios:', error);
    }
  }

  async updateUserStatus(id, status) {
    try {
      await updateUserAuth(id, { status });
      await this.refreshUsers();
    } catch (error) {
      console.warn('No se pudo actualizar el estado de usuario:', error);
    }
  }

  setSearchTerm(term) {
    this.state.searchTerm = term.toLowerCase();
  }

  async searchWeb(query) {
    const normalized = (query || '').trim();
    if (!normalized) {
      this.state.webSearchResults = [];
      this.state.webSearchQuery = '';
      this.notifyStateChanged();
      return [];
    }

    try {
      const response = await searchProductsWeb(normalized);
      const hits = Array.isArray(response?.hits) ? response.hits : [];
      this.state.webSearchQuery = normalized;
      this.state.webSearchResults = hits.map(item => ({
        ...item,
        id: item.id || item.url || `${item.title}-${Math.random()}`,
        title: item.title || item.name || 'Resultado web',
        description: item.description || item.text || 'Resultado de la búsqueda web',
        category: item.category || 'web',
        url: item.url || item.FirstURL || '#',
        price: Number(item.price || 0)
      }));
      this.notifyStateChanged();
      return this.state.webSearchResults;
    } catch (error) {
      console.warn('No se pudo buscar en la web:', error);
      this.state.webSearchResults = [];
      this.state.webSearchQuery = normalized;
      this.notifyStateChanged();
      return [];
    }
  }

  setCategory(category) {
    this.state.selectedCategory = category;
  }

  getFilteredProducts() {
    return this.state.products.filter(product => {
      const matchesSearch = !this.state.searchTerm || product.title.toLowerCase().includes(this.state.searchTerm) || product.description.toLowerCase().includes(this.state.searchTerm);
      const matchesCategory = this.state.selectedCategory === 'all' || product.category === this.state.selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }

  selectProduct(id) {
    this.state.selectedProduct = this.state.products.find(product => product.id === id) || this.state.selectedProduct;
  }

  async login(email, password) {
    try {
      const response = await authLogin({ email, password });
      if (response.token && response.user) {
        this.state.currentUser = new User({ ...response.user, token: response.token });
        this.state.accessToken = response.token;
        this.setupEventSource();
        this.startCartPolling();
        await this.loadBackendOrders();
        await this.loadBackendCart();
        if (this.isAdmin()) {
          await this.refreshUsers();
        }
        this.notifyStateChanged();
        return this.state.currentUser;
      }
    } catch (error) {
      console.warn('Login fallido:', error);
      throw error;
    }
    return null;
  }

  async register(name, email, password, role) {
    if (!name || !email || !password || password.length < 6) {
      throw new Error('Nombre, correo y contraseña son necesarios, y la contraseña debe tener al menos 6 caracteres.');
    }
    try {
      const response = await authRegister({ name, email, password, role });
      if (response.token && response.user) {
        this.state.currentUser = new User({ ...response.user, token: response.token });
        this.state.accessToken = response.token;
        await this.loadBackendOrders();
        await this.loadBackendCart();
        return this.state.currentUser;
      }
    } catch (error) {
      console.warn('Registro fallido:', error);
      throw error;
    }
    return null;
  }

  async logout() {
    try {
      await authLogout();
      await this.unpairWearable();
    } catch (error) {
      console.warn('Error al cerrar sesión:', error);
    }
    this.state.currentUser = null;
    this.state.accessToken = null;
    this.state.orders = [];
    this.state.cartItems = [];
    this.state.wishlist = [];
    this.state.wearableStatus = null;
    localStorage.removeItem('mazapin_wishlist');
    this.closeEventSource();
    this.stopCartPolling();
    this.notifyStateChanged();
  }

  setupEventSource() {
    try {
      this.closeEventSource();
      const base = process.env.REACT_APP_API_BASE_URL || 'http://localhost:4000/api';
      const token = this.state.accessToken;
      const url = `${base}/events${token ? `?token=${encodeURIComponent(token)}` : ''}`;
      const es = new EventSource(url);
      es.addEventListener('stock_update', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          const idx = this.state.products.findIndex(p => p.id === data.productId);
          if (idx >= 0) {
            this.state.products[idx].stock = data.stock;
          }
        } catch (e) {}
        this.notifyStateChanged();
      });
      es.addEventListener('product_added', (ev) => {
        try {
          const product = JSON.parse(ev.data);
          const exists = this.state.products.some(item => item.id === product.id);
          if (!exists) {
            this.state.products = [new Product(product), ...this.state.products];
          } else {
            const idx = this.state.products.findIndex(item => item.id === product.id);
            this.state.products[idx] = new Product({ ...this.state.products[idx], ...product });
          }
          this.state.statusSummary = {
            ...this.state.statusSummary,
            productCount: this.state.products.length
          };
        } catch (e) {}
        this.notifyStateChanged();
      });
      es.addEventListener('cart_update', async (ev) => {
        try {
          const data = JSON.parse(ev.data);
          const currentUserId = this.state.currentUser ? String(this.state.currentUser.id) : null;
          const payloadUserId = data && data.userId !== undefined && data.userId !== null ? String(data.userId) : null;
          const isCurrentUserEvent = !this.state.currentUser || !payloadUserId || currentUserId === payloadUserId;

          if (this.state.currentUser && isCurrentUserEvent) {
            // Always reload cart for reserve/unreserve/checkout to ensure consistency
            if (['reserve', 'unreserve', 'checkout'].includes(data.action)) {
              console.log('Cart update received:', data.action);
              await this.loadBackendCart();
              await this.loadProducts();
              this.notifyStateChanged();
            } else if (data.cartItem) {
              // For other updates, merge locally
              const existing = this.state.cartItems.findIndex(ci => ci.id === data.cartItem.id);
              if (existing >= 0) this.state.cartItems[existing] = data.cartItem;
              else this.state.cartItems.push(data.cartItem);
              this.notifyStateChanged();
            }
          }

          if (this.state.currentUser && ['reserve', 'unreserve', 'checkout'].includes(data.action)) {
            await this.loadBackendCart();
            await this.loadProducts();
            this.notifyStateChanged();
          }
        } catch (e) { console.warn('cart_update error:', e); }
      });
      es.onerror = (e) => {
        // try reconnect later
        this._eventSource && this._eventSource.close();
        this._eventSource = null;
        setTimeout(() => { if (!this._eventSource) this.setupEventSource(); }, 5000);
      };
      this._eventSource = es;
    } catch (e) {
      console.warn('No se pudo iniciar EventSource:', e);
    }
  }

  closeEventSource() {
    try {
      if (this._eventSource) {
        this._eventSource.close();
        this._eventSource = null;
      }
    } catch (e) {}
  }

  async createOrder(productId, quantity, method) {
    if (!this.state.currentUser || this.state.currentUser.role === 'admin') return null;
    const product = this.state.products.find(item => item.id === productId);
    if (!product || quantity < 1 || quantity > product.stock) return null;

    const effectivePrice = this.state.currentUser.role === 'vendor'
      ? Number(product.vendorPrice ?? product.price ?? 0)
      : Number(product.price ?? 0);

    const orderPayload = {
      productId,
      quantity,
      method,
      title: product.title,
      amount: Number((effectivePrice * quantity).toFixed(2)),
      orderType: this.state.currentUser.role === 'vendor' ? 'wholesale' : 'retail'
    };

    try {
      const response = await createOrderAuth(orderPayload);
      const created = response.order || response;
      const order = new Order({
        id: created.id,
        productId,
        title: product.title,
        quantity,
        amount: created.amount,
        method: created.method,
        date: created.date || new Date().toLocaleString('es-ES')
      });
      this.state.orders.push(order);
      return order;
    } catch (error) {
      console.warn('No se pudo crear la orden en el backend:', error);
      return null;
    }
  }

  async addCartItem(productId, quantity = 1, source = 'web') {
    if (!this.state.currentUser) return null;
    const product = this.state.products.find(item => item.id === productId);
    if (!product || quantity < 1) return null;

    try {
      const response = await createCartItemAuth({ productId, quantity, source });
      const item = response.item || response;
      if (!item) return null;

      const existingIndex = this.state.cartItems.findIndex(cartItem => cartItem.id === item.id);
      if (existingIndex >= 0) {
        this.state.cartItems[existingIndex] = item;
      } else {
        this.state.cartItems.push(item);
      }
      this.notifyStateChanged();
      return item;
    } catch (error) {
      console.warn('No se pudo agregar el artículo al carrito:', error);
      return null;
    }
  }

  async removeCartItem(itemId) {
    if (!this.state.currentUser) return false;
    try {
      await removeCartItemAuth(itemId);
      this.state.cartItems = this.state.cartItems.filter(item => item.id !== itemId);
      this.notifyStateChanged();
      return true;
    } catch (error) {
      console.warn('No se pudo eliminar el artículo del carrito:', error);
      return false;
    }
  }

  async updateCartItemQuantity(itemId, quantity) {
    if (!this.state.currentUser) return null;
    try {
      const response = await updateCartItemAuth(itemId, { quantity });
      const updatedItem = response.item || response;
      this.state.cartItems = this.state.cartItems.map(item => item.id === updatedItem.id ? updatedItem : item);
      this.notifyStateChanged();
      return updatedItem;
    } catch (error) {
      console.warn('No se pudo actualizar la cantidad del carrito:', error);
      return null;
    }
  }

  async reserveCartItem(itemId, quantity = null) {
    if (!this.state.currentUser) return null;
    try {
      if (quantity !== null) {
        await this.updateCartItemQuantity(itemId, quantity);
      }
      const response = await reserveCartItemAuth(itemId);
      const reservedItem = response.item || response;
      if (!reservedItem) return null;
      this.state.cartItems = this.state.cartItems.map(item => item.id === reservedItem.id ? reservedItem : item);
      // Update local product stock immediately if backend returned stock info
      try {
        const prodIndex = this.state.products.findIndex(p => p.id === reservedItem.productId);
        if (prodIndex >= 0 && reservedItem.stock !== undefined) {
          this.state.products[prodIndex].stock = reservedItem.stock;
        }
      } catch (e) {
        // ignore local update failure
      }
      // Refresh backend state to ensure consistency
      await this.loadBackendCart();
      await this.loadProducts();
      this.notifyStateChanged();
      return reservedItem;
    } catch (error) {
      console.warn('No se pudo reservar el artículo del carrito:', error);
      throw error;
    }
  }

  async unreserveCartItem(itemId) {
    if (!this.state.currentUser) return null;
    try {
      const response = await unreserveCartItemAuth(itemId);
      const updated = response.item || response;
      if (!updated) return null;
      // update local cart
      this.state.cartItems = this.state.cartItems.map(item => item.id === updated.id ? updated : item);
      // update local product stock if provided
      try {
        const prod = this.state.products.find(p => p.id === updated.productId);
        if (prod && updated.stock !== undefined) {
          prod.stock = updated.stock;
        } else if (prod) {
          // increment by quantity
          prod.stock = (prod.stock || 0) + (updated.quantity || 0);
        }
      } catch (e) {}
      await this.loadBackendCart();
      await this.loadProducts();
      this.notifyStateChanged();
      return updated;
    } catch (error) {
      console.warn('No se pudo quitar el apartado del carrito:', error);
      return null;
    }
  }

  async createProduct(productData) {
    try {
      const response = await createProduct(productData);
      if (!response) return null;
      const createdItem = new Product(response);
      this.state.products = [createdItem, ...this.state.products];
      this.notifyStateChanged();
      return createdItem;
    } catch (error) {
      console.warn('No se pudo crear el producto en el controller:', error);
      return null;
    }
  }

  async reserveProduct(productId, quantity = 1) {
    if (!this.state.currentUser) return null;
    const item = await this.addCartItem(productId, quantity, 'web');
    if (!item) return null;
    const reserved = await this.reserveCartItem(item.id, quantity);
    // optimistic local update: if reserved and backend didn't return stock, decrement locally
    try {
      if (reserved && reserved.productId) {
        const p = this.state.products.find(x => x.id === reserved.productId);
        if (p) {
          // if reserved contains stock, use it; otherwise subtract quantity
          if (reserved.stock !== undefined) {
            p.stock = reserved.stock;
          } else {
            p.stock = Math.max(0, (p.stock || 0) - (reserved.quantity || quantity));
          }
        }
      }
    } catch (e) {}
    await this.loadProducts();
    this.notifyStateChanged();
    return reserved;
  }

  async checkoutCart() {
    if (!this.state.currentUser) return null;
    try {
      const response = await checkoutCartAuth();
      const result = response.success ? response : null;
      if (result) {
        // Update local products optimistically based on purchased items
        try {
          const purchased = result.purchased || [];
          for (const it of purchased) {
            const prod = this.state.products.find(p => p.id === it.productId);
            if (prod) {
              // if backend included final stock in purchase response use it
              if (it.stock !== undefined) {
                prod.stock = it.stock;
              } else {
                prod.stock = Math.max(0, (prod.stock || 0) - (it.quantity || 0));
              }
            }
          }
        } catch (e) {}
        await this.loadBackendCart();
        await this.loadProducts();
      }
      this.notifyStateChanged();
      return result;
    } catch (error) {
      console.warn('No se pudo procesar la compra:', error);
      return null;
    }
  }

  getWishlistCount() {
    return this.state.wishlist.length;
  }

  getReservedProducts() {
    return this.state.cartItems.filter(item => item.reserved).map(item => item.productId);
  }

  getCartTotal() {
    return this.state.cartItems.reduce((total, item) => {
      const effectivePrice = this.state.currentUser?.role === 'vendor'
        ? Number(item.vendorPrice ?? item.price ?? 0)
        : Number(item.price ?? 0);
      return total + effectivePrice * item.quantity;
    }, 0);
  }

  getCartItems() {
    return this.state.cartItems;
  }

  getSalesTotal() {
    return this.state.orders.reduce((total, order) => total + order.amount, 0);
  }

  isAdmin() {
    return this.state.currentUser?.role === 'admin';
  }

  isVendor() {
    return this.state.currentUser?.role === 'vendor';
  }

  isCustomer() {
    return this.state.currentUser?.role === 'customer';
  }

  hasActiveSession() {
    return Boolean(this.state.currentUser);
  }

  getOrderSummary(limit = 6) {
    return this.state.orders.slice(-limit).reverse();
  }

  getWidgetCount() {
    return this.state.connectedWidgets;
  }

  addWidgetConnection() {
    this.state.connectedWidgets += 1;
  }

  async connectWearable() {
    try {
      const wearable = await fetchWearableStatus();
      this.state.wearableStatus = wearable;
      return wearable;
    } catch (error) {
      console.warn('No se pudo conectar al wearable:', error);
      this.state.wearableStatus = null;
      return null;
    }
  }

  async pairWearable() {
    if (!this.state.currentUser) {
      throw new Error('Debes iniciar sesión para sincronizar el wearable.');
    }

    throw new Error('La sincronización debe hacerse desde la app wearable usando el código de tu cuenta. La web no puede vincular un reloj sin ese código.');
  }

  async unpairWearable() {
    try {
      const response = await unpairWearable({
        token: this.state.currentUser?.token || this.state.accessToken || null,
        userId: this.state.currentUser?.id || null
      });
      await this.connectWearable();
      return response;
    } catch (error) {
      console.warn('No se pudo desconectar el wearable:', error);
      throw error;
    }
  }

  getWatchPinHash() {
    return this.state.watchPinHash;
  }

  async saveWatchPin(pin) {
    const hash = await this.hashText(pin);
    this.state.watchPinHash = hash;
  }

  async checkWatchPin(pin) {
    const hash = await this.hashText(pin);
    return hash === this.getWatchPinHash();
  }

  async hashText(value) {
    const bytes = new TextEncoder().encode(String(value));
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  setWatchAuth(authenticated) {
    this.state.watchAuth = {
      authenticated,
      expires: authenticated ? Date.now() + 10 * 60 * 1000 : null
    };
  }

  isWatchAuthValid() {
    return this.state.watchAuth.authenticated && this.state.watchAuth.expires > Date.now();
  }
}
