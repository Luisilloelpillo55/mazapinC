import React from 'react';

export const VendorView = ({ orders, products, onReserveProduct }) => (
  <section className="page-section" id="vendor">
    <div className="section-header">
      <div>
        <p className="section-eyebrow">Proveedor</p>
        <h2>Pedidos mayoristas y reservas de producto</h2>
      </div>
      <p className="section-subtitle">Gestiona tus pedidos de grandes cantidades desde una sola vista.</p>
    </div>
    <div className="report-card">
      <h3>Disponibilidad de inventario</h3>
      <div className="catalog-grid">
        {products.map(product => (
          <article key={product.id} className="product-card">
            <img src={product.image} alt={product.title} />
            <h3>{product.title}</h3>
            <p>{product.description}</p>
            <div className="price"><strong>{`$${product.vendorPrice.toFixed(2)} / unidad`}</strong></div>
            <form
              className="modal-order-form"
              onSubmit={e => {
                e.preventDefault();
                const form = e.currentTarget;
                const qtyInput = form.elements.namedItem('reserveQty');
                const qty = Number(qtyInput?.value ?? 1);
                onReserveProduct(product.id, qty);
              }}
            >
              <label htmlFor={`vendor-qty-${product.id}`}>Cantidad de reserva</label>
              <input id={`vendor-qty-${product.id}`} name="reserveQty" type="number" min="1" max={product.stock} defaultValue="1" required />
              <button className="secondary-button" type="submit" disabled={product.stock <= 0}>Reservar mayoreo</button>
            </form>
          </article>
        ))}
      </div>
    </div>
    <div className="order-panel">
      <div className="section-header">
        <h3>Reservas y pedidos recientes</h3>
      </div>
      <div className="order-table">
        {orders.length ? orders.map(order => (
          <div key={order.id} className="order-row">
            <span>{order.date}</span>
            <span>{order.title}</span>
            <span>{order.quantity}</span>
            <span>{order.orderType || 'mayoreo'}</span>
          </div>
        )) : <div className="empty-state">Aún no hay reservas registradas.</div>}
      </div>
    </div>
  </section>
);
