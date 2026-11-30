import React, { useEffect, useState } from 'react';
import { AppController } from './controllers/appController';
import { HomeView } from './views/HomeView';
import { CatalogView } from './views/CatalogView';
import { DashboardView } from './views/DashboardView';
import { AccountView } from './views/AccountView';
import { AdminView } from './views/AdminView';
import { VendorView } from './views/VendorView';
import { NotificationMessage } from './components/NotificationMessage';
import { TermsView } from './views/TermsView';
import { ContactView } from './views/ContactView';
import './App.css';

const controller = new AppController();

function App() {
  const [activeSection, setActiveSection] = useState('home');
  const [pageAnimating, setPageAnimating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuFocusIndex, setMenuFocusIndex] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [clock, setClock] = useState(new Date());

  const [, setRenderTick] = useState(0);
  const [notification, setNotification] = useState(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [webSearchOpen, setWebSearchOpen] = useState(false);
  const [webSearchQuery, setWebSearchQuery] = useState('');
  const [webSearchResults, setWebSearchResults] = useState([]);
  const [webSearchLoading, setWebSearchLoading] = useState(false);

  const notify = React.useCallback((message, type = 'info') => {
    setNotification({ message, type });
    window.setTimeout(() => setNotification(null), 5000);
  }, []);

  useEffect(() => {
    controller.setStateChangedHandler(() => setRenderTick(prev => prev + 1));

    async function start() {
      await controller.init();
      setRenderTick(prev => prev + 1);
    }
    start();

    return () => controller.setStateChangedHandler(null);
  }, []);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    const tick = () => setClock(new Date());
    const syncWhenVisible = async () => {
      if (!controller.state.currentUser) return;
      try {
        await controller.loadBackendCart();
        await controller.loadProducts();
      } catch (error) {
        console.warn('No se pudo sincronizar al volver a la pestaña:', error);
      }
    };

    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('focus', syncWhenVisible);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        syncWhenVisible();
      }
    });
    const intervalId = setInterval(tick, 1000);

    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('focus', syncWhenVisible);
      document.removeEventListener('visibilitychange', syncWhenVisible);
      clearInterval(intervalId);
    };
  }, []);

  const currentUser = controller.state.currentUser;
  const statusSummary = controller.state.statusSummary;

  const navButtons = React.useMemo(() => {
    const publicMenu = [
      { id: 'home', label: 'Inicio' },
      { id: 'catalog', label: 'Catálogo' },
      { id: 'account', label: 'Cuenta' }
    ];

    if (!currentUser) {
      return publicMenu;
    }

    const authenticatedMenu = [...publicMenu];
    if (controller.isAdmin()) {
      authenticatedMenu.push({ id: 'dashboard', label: 'Dashboard' });
      authenticatedMenu.push({ id: 'admin', label: 'Usuarios' });
    }
    if (controller.isVendor()) {
      authenticatedMenu.push({ id: 'vendor', label: 'Proveedor' });
    }

    return authenticatedMenu;
  }, [currentUser]);

  const refresh = React.useCallback(() => setRenderTick(prev => prev + 1), []);

  const handleNavigate = React.useCallback(
    section => {
      setPageAnimating(true);
      setTimeout(() => {
        setActiveSection(section);
        setMenuOpen(false);
        setMenuFocusIndex(navButtons.findIndex(button => button.id === section));
        refresh();
        setPageAnimating(false);
      }, 200);
    },
    [navButtons, refresh]
  );

  useEffect(() => {
    const handleKeyDown = event => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        return;
      }

      if (event.key === 'ArrowRight' && !menuOpen) {
        setMenuOpen(true);
        return;
      }

      if (!menuOpen) {
        return;
      }

      if (event.key === 'ArrowDown') {
        setMenuFocusIndex(index => (index + 1) % navButtons.length);
        event.preventDefault();
      }

      if (event.key === 'ArrowUp') {
        setMenuFocusIndex(index => (index - 1 + navButtons.length) % navButtons.length);
        event.preventDefault();
      }

      if (event.key === 'Enter') {
        const targetSection = navButtons[menuFocusIndex]?.id;
        if (targetSection) {
          handleNavigate(targetSection);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen, menuFocusIndex, handleNavigate, navButtons.length, navButtons]);

  useEffect(() => {
    if (!currentUser && ['dashboard', 'vendor', 'admin'].includes(activeSection)) {
      setActiveSection('account');
      return;
    }

    if (currentUser) {
      if (activeSection === 'dashboard' && !controller.isAdmin()) {
        setActiveSection('account');
      }
      if (activeSection === 'admin' && !controller.isAdmin()) {
        setActiveSection('account');
      }
      if (activeSection === 'vendor' && !controller.isVendor()) {
        setActiveSection('account');
      }
    }
  }, [activeSection, currentUser]);

  const filteredProducts = controller.getFilteredProducts();
  const categories = ['all', ...new Set(controller.state.products.map(product => product.category))];
  const selectedProduct = controller.state.selectedProduct;

  const handleToggleMenu = () => setMenuOpen(open => !open);

  const handleSearch = term => {
    controller.setSearchTerm(term);
    refresh();
  };

  const handleHomeSearch = (term, goToCatalog = true) => {
    controller.setSearchTerm(term);
    if (goToCatalog) {
      setActiveSection('catalog');
    }
    refresh();
  };

  const handleWebSearch = async term => {
    const value = (term || '').trim();
    setWebSearchQuery(value);

    if (!value) {
      setWebSearchResults([]);
      return;
    }

    setWebSearchLoading(true);
    try {
      const results = await controller.searchWeb(value);
      setWebSearchResults(results);
    } catch (error) {
      setWebSearchResults([]);
      notify(error.message || 'No se pudo buscar en la web', 'error');
    } finally {
      setWebSearchLoading(false);
    }
  };

  const handleCategoryChange = category => {
    controller.setCategory(category);
    refresh();
  };

  const handleSelectProduct = id => {
    controller.selectProduct(id);
    setDetailModalOpen(true);
    refresh();
  };

  const handleCloseProductModal = () => {
    setDetailModalOpen(false);
  };

  const handleAddToCart = async (productId, quantity) => {
    const item = await controller.addCartItem(productId, quantity, 'web');
    if (item) {
      notify('Artículo agregado al carrito', 'success');
    } else {
      notify('No se pudo agregar el artículo al carrito', 'error');
    }
    refresh();
  };

  const handleRemoveCartItem = async itemId => {
    const removed = await controller.removeCartItem(itemId);
    if (removed) {
      notify('Artículo eliminado del carrito', 'success');
    } else {
      notify('No se pudo eliminar el artículo del carrito', 'error');
    }
    refresh();
  };

  const handleReserveCartItem = async itemId => {
    try {
      const reserved = await controller.reserveCartItem(itemId);
      if (reserved) {
        notify('Reserva registrada y wearable notificado', 'success');
      } else {
        notify('No se pudo registrar la reserva', 'error');
      }
    } catch (error) {
      notify(error.message || 'No se pudo registrar la reserva', 'error');
    }
    refresh();
  };

  const handleUnreserveCartItem = async itemId => {
    try {
      const unreserved = await controller.unreserveCartItem(itemId);
      if (unreserved) {
        notify('Apartado eliminado', 'success');
      } else {
        notify('No se pudo eliminar el apartado', 'error');
      }
    } catch (error) {
      notify(error.message || 'No se pudo quitar el apartado', 'error');
    }
    refresh();
  };

  const handleReserveProduct = async (productId, quantity = 1) => {
    if (!currentUser) {
      notify('Inicia sesión para reservar', 'error');
      return;
    }
    try {
      const reserved = await controller.reserveProduct(productId, quantity);
      if (reserved) {
        notify(`Producto reservado exitosamente (${quantity} unidad${quantity === 1 ? '' : 'es'})`, 'success');
      } else {
        notify('No se pudo reservar el producto', 'error');
      }
    } catch (error) {
      notify(error.message || 'No se pudo reservar el producto', 'error');
    }
    refresh();
  };

  const handleReserveNow = async (productId, quantity) => {
    if (!currentUser) {
      notify('Inicia sesión para reservar', 'error');
      return;
    }
    try {
      const reserved = await controller.reserveProduct(productId, quantity);
      if (reserved) {
        notify(`Reserva de ${quantity} unidad${quantity === 1 ? '' : 'es'} registrada`, 'success');
      } else {
        notify('No se pudo reservar el producto', 'error');
      }
    } catch (error) {
      notify(error.message || 'No se pudo reservar el producto', 'error');
    }
    refresh();
  };

  const handleUpdateCartQuantity = async (itemId, quantity) => {
    if (!currentUser) return;
    try {
      const updated = await controller.updateCartItemQuantity(itemId, quantity);
      if (updated) {
        notify('Cantidad actualizada', 'success');
      }
    } catch (error) {
      notify(error.message || 'No se pudo actualizar la cantidad', 'error');
    }
    refresh();
  };

  const cartItems = controller.getCartItems();
  const cartTotal = controller.getCartTotal();

  const handleLogin = async (email, password) => {
    try {
      const user = await controller.login(email, password);
      if (!user) {
        notify('Credenciales incorrectas', 'error');
        return;
      }
      notify('Sesión iniciada correctamente', 'success');
      refresh();
    } catch (error) {
      notify(error.message || 'Credenciales incorrectas', 'error');
    }
  };

  const handleCreateProduct = async productData => {
    try {
      const created = await controller.createProduct(productData);
      if (created) {
        notify('Producto creado correctamente', 'success');
        refresh();
        return { success: true };
      }
      const message = 'No se pudo crear el producto';
      notify(message, 'error');
      return { success: false, message };
    } catch (error) {
      const message = error?.message || 'No se pudo crear el producto';
      console.error('Error creando producto:', error);
      notify(message, 'error');
      return { success: false, message };
    }
  };

  const handleToggleUserStatus = async (id, newStatus) => {
    try {
      await controller.updateUserStatus(id, newStatus);
      notify(`Usuario ${newStatus === 'enabled' ? 'habilitado' : 'deshabilitado'} correctamente`, 'success');
      setRenderTick(prev => prev + 1);
    } catch (error) {
      notify(error.message || 'No se pudo actualizar el estado de usuario', 'error');
    }
  };

  const handleRegister = async (name, email, password, role) => {
    try {
      const user = await controller.register(name, email, password, role);
      if (!user) {
        notify('No se pudo crear la cuenta', 'error');
        return;
      }
      notify('Cuenta creada correctamente', 'success');
      refresh();
    } catch (error) {
      notify(error.message || 'No se pudo crear la cuenta', 'error');
    }
  };

  const handleLogout = async () => {
    await controller.logout();
    refresh();
  };

  const handlePairWearable = async () => {
    try {
      const response = await controller.pairWearable();
      notify(response?.message || 'Wearable sincronizado correctamente', 'success');
    } catch (error) {
      notify(error.message || 'No se pudo sincronizar el wearable', 'error');
    }
    refresh();
  };

  const handleUnpairWearable = async () => {
    try {
      const response = await controller.unpairWearable();
      notify(response?.message || 'Wearable desconectado correctamente', 'success');
    } catch (error) {
      notify(error.message || 'No se pudo desconectar el wearable', 'error');
    }
    refresh();
  };

  const handleRefreshWearableStatus = async () => {
    await controller.connectWearable();
    refresh();
  };


  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-panel">
          <button className="brand" type="button" onClick={() => handleNavigate('home')}>Mazapin</button>
          <div className="brand-tag">Tienda de mazapanes y ecosistema inteligente</div>
        </div>
        <div className="header-actions">
          {activeSection !== 'home' && (
            <button className="back-button" type="button" onClick={() => handleNavigate('home')}>
              ← Volver
            </button>
          )}
          <div className="header-status">
            <span>{online ? 'Online' : 'Offline'}</span>
            <span className="clock">{clock.toLocaleTimeString('es-ES', { hour12: false })}</span>
          </div>
          <button className={`menu-toggle ${menuOpen ? 'open' : ''}`} type="button" aria-label="Abrir menú" aria-expanded={menuOpen} onClick={handleToggleMenu}>
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <div className={`menu-drawer ${menuOpen ? 'open' : ''}`} role="menu" aria-hidden={!menuOpen}>
        <nav className="drawer-nav" aria-label="Navegación de la aplicación">
          {navButtons.map((button, index) => (
            <button
              key={button.id}
              className={`drawer-link ${activeSection === button.id ? 'active' : ''}`}
              type="button"
              role="menuitem"
              aria-current={activeSection === button.id ? 'page' : undefined}
              onClick={() => handleNavigate(button.id)}
              tabIndex={menuOpen ? 0 : -1}
              autoFocus={menuOpen && menuFocusIndex === index}
            >
              {button.label}
            </button>
          ))}
        </nav>
      </div>
      <div className={`drawer-backdrop ${menuOpen ? 'visible' : ''}`} onClick={() => setMenuOpen(false)} />

      <main className={`main-content ${pageAnimating ? 'page-fade' : ''}`}>
        <NotificationMessage message={notification?.message} type={notification?.type} />
        {purchaseSuccess && (
          <div className="purchase-overlay">
            <div className="purchase-animation-card">
              <div className="purchase-checkmark">✓</div>
              <p>Compra realizada</p>
            </div>
          </div>
        )}
        {activeSection === 'home' && <HomeView
          onNavigate={handleNavigate}
          statusSummary={statusSummary}
          currentUser={currentUser}
          products={controller.state.products}
          searchTerm={controller.state.searchTerm}
          onSearch={handleHomeSearch}
          webSearchOpen={webSearchOpen}
          webSearchQuery={webSearchQuery}
          webSearchResults={webSearchResults}
          webSearchLoading={webSearchLoading}
          onToggleWebSearch={() => setWebSearchOpen(open => !open)}
          onWebSearch={handleWebSearch}
        />}
        {activeSection === 'terms' && <TermsView />}
        {activeSection === 'contact' && <ContactView />}
        {activeSection === 'catalog' && <CatalogView
          currentUser={controller.state.currentUser}
          searchTerm={controller.state.searchTerm}
          category={controller.state.selectedCategory}
          categories={categories}
          products={filteredProducts}
          selectedProduct={selectedProduct}
          cartItems={cartItems}
          cartTotal={cartTotal}
          detailModalOpen={detailModalOpen}
          wishlistProducts={controller.getWishlistProducts()}
          reservedProducts={controller.state.cartItems.filter(item => item.reserved)}
          isWishlisted={productId => controller.isWishlisted(productId)}
          onSearch={handleSearch}
          onCategoryChange={handleCategoryChange}
          onSelectProduct={handleSelectProduct}
          onCloseModal={handleCloseProductModal}
          onAddToCart={handleAddToCart}
          onRemoveCartItem={handleRemoveCartItem}
          onReserveCartItem={handleReserveCartItem}
          onReserveProduct={handleReserveProduct}
          onReserveNow={handleReserveNow}
          onUpdateCartQuantity={handleUpdateCartQuantity}
          onToggleWishlist={productId => { controller.toggleWishlist(productId); refresh(); }}
          onCheckoutCart={async () => {
            const result = await controller.checkoutCart();
            if (result) {
              notify('Compra realizada correctamente', 'success');
              setPurchaseSuccess(true);
              window.setTimeout(() => setPurchaseSuccess(false), 2400);
            } else {
              notify('No se pudo completar la compra', 'error');
            }
            refresh();
          }}
          onUnreserveCartItem={handleUnreserveCartItem}
        />}
        {activeSection === 'dashboard' && <DashboardView statusSummary={statusSummary} customerCount={controller.state.users.length} connectedWidgets={controller.getWidgetCount()} orders={controller.getOrderSummary()} />}
        {activeSection === 'vendor' && controller.isVendor() && <VendorView orders={controller.getOrderSummary()} products={controller.state.products} onReserveProduct={handleReserveProduct} />}
        {activeSection === 'admin' && controller.isAdmin() && <AdminView
          users={controller.state.users}
          onRefresh={async () => { await controller.refreshUsers(); setRenderTick(prev => prev + 1); }}
          onToggleStatus={handleToggleUserStatus}
          onCreateProduct={async productData => {
            const result = await handleCreateProduct(productData);
            if (result.success) setRenderTick(prev => prev + 1);
            return result;
          }}
        />}
        {activeSection === 'account' && <AccountView currentUser={controller.state.currentUser} wearableStatus={controller.state.wearableStatus} onLogin={handleLogin} onRegister={handleRegister} onLogout={handleLogout} onPairWearable={handlePairWearable} onUnpairWearable={handleUnpairWearable} onRefreshWearableStatus={handleRefreshWearableStatus} />}
      </main>
      <footer className="app-footer">
        <div>
          <strong>Mazapin</strong> · Innovación en venta de mazapanes, dispositivos inteligentes y experiencia SA.
        </div>
        <div>
          <button type="button" className="footer-link" onClick={() => handleNavigate('terms')}>Términos y condiciones</button>
          {' · '}
          <button type="button" className="footer-link" onClick={() => handleNavigate('contact')}>Contactar</button>
        </div>
        <div>© 2026 Mazapin. Todos los derechos reservados.</div>
      </footer>
    </div>
  );
}

export default App;
