import React from 'react';

export const DashboardView = ({ statusSummary, customerCount, connectedWidgets, orders }) => (
  <section className="page-section" id="dashboard">
    <div className="section-header">
      <div>
        <p className="section-eyebrow">Dashboard</p>
        <h2>Control SA moderno y analítica rápida</h2>
      </div>
      <p className="section-subtitle">Gestiona inventarios, pedidos y dispositivos con una vista unificada y elegante.</p>
    </div>
    <div className="dashboard-grid">
      <article className="dashboard-card">
        <h3>Facturación total</h3>
        <p className="dashboard-value">${statusSummary.totalRevenue.toFixed(2)}</p>
        <small>Ingresos reales obtenidos desde la base de datos.</small>
      </article>
      <article className="dashboard-card">
        <h3>Usuarios registrados</h3>
        <p className="dashboard-value">{customerCount}</p>
        <small>Miembros activos del sistema.</small>
      </article>
      <article className="dashboard-card">
        <h3>Integraciones conectadas</h3>
        <p className="dashboard-value">{connectedWidgets}</p>
        <small>Conexiones de widgets y wearables.</small>
      </article>
      <article className="dashboard-card">
        <h3>Productos disponibles</h3>
        <p className="dashboard-value">{statusSummary.productCount}</p>
        <small>Catálogo actual en el inventario.</small>
      </article>
      <article className="dashboard-card">
        <h3>Pedidos registrados</h3>
        <p className="dashboard-value">{statusSummary.orderCount}</p>
        <small>Compras y reservas realizadas.</small>
      </article>
      <article className="dashboard-card">
        <h3>Últimos pedidos</h3>
        <p className="dashboard-value">{orders.length}</p>
        <small>Visualización de actividad reciente.</small>
      </article>
    </div>
    <div className="order-panel">
      <div className="section-header">
        <div>
          <h3>Pedidos recientes</h3>
          <p className="section-subtitle">Revisa los últimos pedidos y métodos de pago en una sola pantalla.</p>
        </div>
      </div>
      <div className="order-table">
        {orders.length ? orders.map(order => (
          <div className="order-row" key={order.id}>
            <span>{order.date}</span>
            <span>{order.title}</span>
            <span>${order.amount.toFixed(2)}</span>
            <span>{order.method}</span>
          </div>
        )) : <div className="empty-state">Aún no hay pedidos registrados.</div>}
      </div>
    </div>
  </section>
);
