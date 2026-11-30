import React from 'react';

export const CatalogView = ({
  currentUser,
  searchTerm,
  category,
  categories,
  products,
  selectedProduct,
  cartItems,
  cartTotal,
  detailModalOpen,
  wishlistProducts,
  reservedProducts,
  isWishlisted,
  onSearch,
  onCategoryChange,
  onSelectProduct,
  onCloseModal,
  onAddToCart,
  onRemoveCartItem,
  onReserveCartItem,
  onReserveProduct,
  onReserveNow,
  onUpdateCartQuantity,
  onToggleWishlist,
  onCheckoutCart,
  onUnreserveCartItem
}) => (
  <section className="page-section" id="catalog">
    <div className="section-header">
      <div>
        <p className="section-eyebrow">Catálogo</p>
        <h2>Elige mazapanes para tu negocio o entrega directa</h2>
      </div>
      <div className="search-panel">
        <input value={searchTerm} onChange={e => onSearch(e.target.value)} type="search" placeholder="Buscar mazapanes..." aria-label="Buscar producto" />
        <select value={category} onChange={e => onCategoryChange(e.target.value)} aria-label="Filtrar categoría">
          {categories.map(cat => (
            <option key={cat} value={cat}>{cat === 'all' ? 'Todas las categorías' : cat}</option>
          ))}
        </select>
      </div>
    </div>
    {(wishlistProducts.length > 0 || reservedProducts.length > 0) && (
      <div className="catalog-summary-bar">
        {wishlistProducts.length > 0 && (
          <div className="summary-pill wishlist-pill">
            <span>❤️ Deseados ({wishlistProducts.length})</span>
            <div className="summary-list">{wishlistProducts.map(item => item.title).join(', ')}</div>
          </div>
        )}
        {reservedProducts.length > 0 && (
          <div className="summary-pill reserved-pill">
            <span>📦 Apartados ({reservedProducts.length})</span>
            <div className="summary-list">{reservedProducts.map(item => item.title).join(', ')}</div>
          </div>
        )}
      </div>
    )}
    <div className="catalog-grid">
      {products.length ? products.map(product => {
        const cartItem = reservedProducts.find(item => item.productId === product.id);
        const reserved = Boolean(cartItem);
        const effectivePrice = currentUser?.role === 'vendor' ? product.vendorPrice : product.price;
        return (
          <article key={product.id} className="product-card" onClick={() => onSelectProduct(product.id)}>
            <button
              className={`wishlist-button ${isWishlisted(product.id) ? 'active' : ''}`}
              type="button"
              onClick={e => { e.stopPropagation(); onToggleWishlist(product.id); }}
              aria-label={isWishlisted(product.id) ? 'Quitar de deseos' : 'Agregar a deseos'}
            >
              ♥
            </button>
            <img src={product.image} alt={product.title} />
            <div className="badge">{product.badge}</div>
            <h3>{product.title}</h3>
            {reserved && <span className="product-reserved-badge">Apartado</span>}
            <p>{product.description}</p>
            <div className="price"><strong>{`$${effectivePrice.toFixed(2)}`}</strong><span>{`Proveedor $${product.vendorPrice.toFixed(2)}`}</span></div>
            <div className="product-actions">
              <button className="secondary-button" type="button">Ver detalle</button>
              {reserved ? (
                <button className="tertiary-button" type="button" onClick={e => { e.stopPropagation(); onUnreserveCartItem(cartItem.id); }}>Desapartar</button>
              ) : (
                <button className="primary-button" type="button" onClick={e => { e.stopPropagation(); onReserveProduct(product.id); }} disabled={product.stock <= 0}>Reservar</button>
              )}
            </div>
          </article>
        );
      }) : <div className="empty-state">No se encontraron productos para los filtros actuales.</div>}
    </div>
    <div className="catalog-detail-summary">
      <div className="cart-card">
        <h3>Carrito</h3>
        {cartItems.length ? (
          <>
            <div className="cart-total">Total: ${cartTotal.toFixed(2)}</div>
            <button className="primary-button full-width" type="button" onClick={onCheckoutCart}>Pagar carrito</button>
            <div className="cart-list">
              {cartItems.map(item => (
                <div key={item.id} className="cart-item">
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.quantity} x ${item.price.toFixed(2)}</p>
                    <span>{item.reserved ? 'Reservado' : item.source === 'wearable' ? 'Solicitado desde wearable' : 'En carrito'}</span>
                    {!item.reserved && (
                      <form className="cart-quantity-form" onSubmit={e => { e.preventDefault(); const qty = Number(e.target.qty.value); onUpdateCartQuantity(item.id, qty); }}>
                        <label>
                          Cantidad
                          <input name="qty" type="number" min="1" max={item.stock} defaultValue={item.quantity} />
                        </label>
                        <button className="tertiary-button" type="submit">Actualizar</button>
                      </form>
                    )}
                  </div>
                  <div className="cart-action-group">
                    {!item.reserved && (
                      <button className="secondary-button" type="button" onClick={() => onReserveCartItem(item.id)}>Reservar</button>
                    )}
                    <button className="secondary-button" type="button" onClick={() => onRemoveCartItem(item.id)}>Eliminar</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="empty-state">Tu carrito está vacío. Selecciona un producto para agregarlo.</div>
        )}
      </div>
    </div>
    {detailModalOpen && selectedProduct && (
      <div className="modal-backdrop" role="dialog" aria-modal="true">
        <div className="product-modal">
          <button className="modal-close" type="button" onClick={onCloseModal}>Cerrar</button>
          <img src={selectedProduct.image} alt={selectedProduct.title} />
          <div className="modal-copy">
            <h3>{selectedProduct.title}</h3>
            <p>{selectedProduct.description}</p>
            <ul>
              <li><strong>Categoría:</strong> {selectedProduct.category}</li>
              <li><strong>Precio cliente:</strong> ${selectedProduct.price.toFixed(2)}</li>
              <li><strong>Precio proveedor:</strong> ${selectedProduct.vendorPrice.toFixed(2)}</li>
              <li><strong>Stock:</strong> {selectedProduct.stock} unidades</li>
            </ul>
            <form className="modal-order-form" onSubmit={e => { e.preventDefault(); const qty = Number(e.target.qty.value); onAddToCart(selectedProduct.id, qty); }}>
              <label>Cantidad<input name="qty" type="number" min="1" max={selectedProduct.stock} defaultValue="1" required /></label>
              <button className="primary-button" type="submit" disabled={!currentUser || currentUser.role === 'admin'}>{currentUser ? 'Agregar al carrito' : 'Inicia sesión para agregar'}</button>
              {!currentUser && <small className="section-subtitle">Debes iniciar sesión para guardar productos.</small>}
            </form>
            <form className="modal-order-form" onSubmit={e => { e.preventDefault(); const qty = Number(e.target.reserveQty.value); onReserveNow(selectedProduct.id, qty); }}>
              <label>Reservar cantidad<input name="reserveQty" type="number" min="1" max={selectedProduct.stock} defaultValue="1" required /></label>
              <button className="secondary-button" type="submit" disabled={!currentUser}>{currentUser ? 'Reservar ahora' : 'Inicia sesión para reservar'}</button>
            </form>
          </div>
        </div>
      </div>
    )}
  </section>
);
