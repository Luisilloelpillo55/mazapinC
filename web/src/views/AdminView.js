import React from 'react';

export const AdminView = ({ users, onRefresh, onToggleStatus, onCreateProduct }) => {
  const [formState, setFormState] = React.useState({
    title: '',
    description: '',
    category: '',
    price: '',
    vendorPrice: '',
    stock: '',
    badge: '',
    image: ''
  });
  const [submitting, setSubmitting] = React.useState(false);
  const [feedbackMessage, setFeedbackMessage] = React.useState('');

  const handleChange = event => {
    const { name, value } = event.target;
    setFormState(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async event => {
    event.preventDefault();
    if (!onCreateProduct) {
      console.warn('Falta onCreateProduct en AdminView');
      return;
    }
    setSubmitting(true);
    setFeedbackMessage('');
    try {
      const result = await onCreateProduct({
        title: formState.title,
        description: formState.description,
        category: formState.category,
        price: Number(formState.price),
        vendorPrice: Number(formState.vendorPrice),
        stock: Number(formState.stock),
        badge: formState.badge,
        image: formState.image || null
      });
      const success = typeof result === 'boolean' ? result : result?.success;
      if (success) {
        setFeedbackMessage('Producto creado correctamente.');
        setFormState({ title: '', description: '', category: '', price: '', vendorPrice: '', stock: '', badge: '', image: '' });
      } else {
        setFeedbackMessage(result?.message || 'No se pudo crear el producto. Revisa los campos e intenta de nuevo.');
      }
    } catch (error) {
      console.error('Error creando producto en AdminView:', error);
      setFeedbackMessage('Ocurrió un error al crear el producto. Intenta de nuevo más tarde.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="page-section" id="admin">
      <div className="section-header">
        <div>
          <p className="section-eyebrow">Administración</p>
          <h2>Gestión de usuarios y catálogo</h2>
        </div>
        <p className="section-subtitle">Habilita y deshabilita cuentas, y añade nuevos mazapanes de forma elegante.</p>
      </div>
      <div className="admin-product-form">
        <div className="section-header">
          <h3>Crear nuevo producto</h3>
        </div>
        <form className="product-form" onSubmit={handleSubmit}>
          <div className="form-row">
            <label>
              Título
              <input name="title" value={formState.title} onChange={handleChange} required />
            </label>
            <label>
              Categoría
              <input name="category" value={formState.category} onChange={handleChange} required />
            </label>
          </div>
          <label>
            Descripción
            <textarea name="description" value={formState.description} onChange={handleChange} required />
          </label>
          <div className="form-row">
            <label>
              Precio cliente
              <input name="price" type="number" min="0" step="0.01" value={formState.price} onChange={handleChange} required />
            </label>
            <label>
              Precio proveedor
              <input name="vendorPrice" type="number" min="0" step="0.01" value={formState.vendorPrice} onChange={handleChange} required />
            </label>
          </div>
          <div className="form-row">
            <label>
              Stock
              <input name="stock" type="number" min="0" value={formState.stock} onChange={handleChange} required />
            </label>
            <label>
              Badge
              <input name="badge" value={formState.badge} onChange={handleChange} placeholder="Nuevo, Top, Premium" />
            </label>
          </div>
          <label>
            Imagen (URL)
            <input name="image" value={formState.image} onChange={handleChange} placeholder="https://..." />
          </label>
          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? 'Creando...' : 'Crear producto'}
          </button>
        </form>
        {feedbackMessage && <div className="admin-form-feedback">{feedbackMessage}</div>}
      </div>
      <div className="report-card">
        <div className="section-header">
          <h3>Usuarios registrados</h3>
          <button className="secondary-button" type="button" onClick={onRefresh}>Actualizar</button>
        </div>
        <div className="order-table">
        {users.length ? users.map(user => {
          const status = user.status || 'enabled';
          const nextStatus = status === 'enabled' ? 'disabled' : 'enabled';
          return (
            <div className="order-row" key={user.id}>
              <span>{user.name}</span>
              <span>{user.email}</span>
              <span>{user.role}</span>
              <span>{status}</span>
              <button className="secondary-button" type="button" onClick={() => onToggleStatus(user.id, nextStatus)}>
                {status === 'enabled' ? 'Deshabilitar' : 'Habilitar'}
              </button>
            </div>
          );
        }) : <div className="empty-state">No hay registros de usuarios.</div>}
        </div>
      </div>
    </section>
  );
};
