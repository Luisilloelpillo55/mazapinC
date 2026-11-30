import React from 'react';

export const HomeView = ({
  onNavigate,
  statusSummary,
  currentUser,
  products = [],
  searchTerm = '',
  onSearch,
  webSearchOpen = false,
  webSearchQuery = '',
  webSearchResults = [],
  webSearchLoading = false,
  onToggleWebSearch,
  onWebSearch
}) => {
  const query = searchTerm.trim().toLowerCase();
  const suggestions = query
    ? products.filter(product =>
        product.title.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query)
      ).slice(0, 4)
    : products.slice(0, 4);

  return (
    <section className="page-section" id="home">
      <div className="hero-panel">
        <div className="hero-copy">
          <span className="eyebrow">Mazapin</span>
          <h1>Compra tus mazapanes favoritos a precios increibles.</h1>
          <p>Conecta con tu smartwatch para no perderte ofertas increibles.</p>
          <div className="hero-actions">
            <button className="primary-button" type="button" onClick={() => onNavigate('catalog')}>Explorar catálogo</button>
            <button className="secondary-button" type="button" onClick={() => onNavigate(currentUser?.role === 'admin' ? 'dashboard' : 'account')}>{currentUser ? 'Ir a cuenta' : 'Iniciar sesión'}</button>
          </div>
        </div>

        <aside className="hero-search-panel" aria-label="Búsqueda independiente de productos">
          <div className="search-header-row">
            <label htmlFor="hero-search">Buscar productos</label>
            <button
              type="button"
              className="web-search-toggle"
              aria-expanded={webSearchOpen}
              onClick={onToggleWebSearch}
            >
              {webSearchOpen ? 'Ocultar web' : 'Busca en la web'}
            </button>
          </div>

          <div className="search-inline">
            <input
              id="hero-search"
              type="search"
              value={searchTerm}
              placeholder="Busca por nombre, categoría o descripción..."
              onChange={event => onSearch(event.target.value, false)}
            />
            <button type="button" onClick={() => onSearch(searchTerm, true)}>Ir</button>
          </div>

          {webSearchOpen && (
            <div className="web-search-panel">
              <div className="search-inline web-inline">
                <input
                  type="search"
                  value={webSearchQuery}
                  placeholder="Buscar en la web..."
                  onChange={event => onWebSearch(event.target.value)}
                />
                <button type="button" onClick={() => onWebSearch(webSearchQuery)}>Buscar</button>
              </div>

              {webSearchLoading ? (
                <div className="search-empty">Buscando resultados...</div>
              ) : webSearchQuery && webSearchResults.length === 0 ? (
                <div className="search-empty">No hay resultados para “{webSearchQuery}”.</div>
              ) : webSearchResults.length ? (
                <ul className="search-suggestions web-results">
                  {webSearchResults.map(product => (
                    <li key={product.id} className="search-suggestion">
                      <div>
                        <div className="search-suggestion-title">{product.title}</div>
                        <div className="search-suggestion-meta">{product.description}</div>
                      </div>
                      <button
                        type="button"
                        className="search-suggestion-button"
                        onClick={() => window.open(product.url || '#', '_blank', 'noopener,noreferrer')}
                      >
                        Abrir
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          {query ? (
            suggestions.length ? (
              <ul className="search-suggestions">
                {suggestions.map(product => (
                  <li key={product.id} className="search-suggestion">
                    <div>
                      <div className="search-suggestion-title">{product.title}</div>
                      <div className="search-suggestion-meta">{product.category} · ${product.price.toFixed(2)}</div>
                    </div>
                    <button type="button" className="search-suggestion-button" onClick={() => { onSearch(product.title, true); }}>Ver</button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="search-empty">No hay coincidencias para “{searchTerm}”.</div>
            )
          ) : (
            <ul className="search-suggestions">
              {products.slice(0, 3).map(product => (
                <li key={product.id} className="search-suggestion">
                  <div>
                    <div className="search-suggestion-title">{product.title}</div>
                    <div className="search-suggestion-meta">{product.category}</div>
                  </div>
                  <button type="button" className="search-suggestion-button" onClick={() => { onSearch(product.title, true); }}>Ver</button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {currentUser?.role === 'admin' && (
          <section className="hero-card">
            <div>
              <span className="eyebrow">Resumen global</span>
              <h2>Rendimiento en tiempo real</h2>
            </div>
            <div className="hero-card-grid">
              <article className="stat-card">
                <span className="stat-number">{statusSummary.productCount}</span>
                <span className="stat-label">Productos</span>
              </article>
              <article className="stat-card">
                <span className="stat-number">{statusSummary.orderCount}</span>
                <span className="stat-label">Pedidos</span>
              </article>
              <article className="stat-card">
                <span className="stat-number">${statusSummary.totalRevenue.toFixed(2)}</span>
                <span className="stat-label">Ingresos</span>
              </article>
            </div>
          </section>
        )}
      </div>
      <div className="feature-grid">
        <article className="feature-card">
          <h3>Panel SA</h3>
          <p>Supervisa ventas, clientes y dispositivos conectados con estilo moderno y datos accionables.</p>
        </article>
        <article className="feature-card">
          <h3>Catálogo premium</h3>
          <p>Filtros avanzados, selección de productos y simulación de pago para tu tienda inteligente.</p>
        </article>
        <article className="feature-card">
          <h3>Widget integrado</h3>
          <p>Simula la conexión de Smart TV y wearables con un diseño pensado para interacción rápida.</p>
        </article>
      </div>
    </section>
  );
};
