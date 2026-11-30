import React from 'react';

export const AccountView = ({ currentUser, wearableStatus, onLogin, onRegister, onLogout, onPairWearable, onUnpairWearable, onRefreshWearableStatus }) => {
  const connected = wearableStatus?.connected;
  const statusMessage = wearableStatus?.message || (connected ? 'Wearable sincronizado y listo.' : 'Wearable desconectado. Sincroniza desde tu cuenta web.');

  return (
    <section className="page-section" id="account">
      <div className="section-header">
        <div>
          <p className="section-eyebrow">Cuenta</p>
          <h2>Acceso seguro y perfil profesional</h2>
        </div>
        <p className="section-subtitle">Administra tu usuario, tu wearable y el estado de sincronización desde un solo lugar.</p>
      </div>

      <div className="account-grid">
        {!currentUser ? (
          <>
            <form className="auth-card" onSubmit={e => { e.preventDefault(); onLogin(e.target.loginEmail.value, e.target.loginPassword.value); }}>
              <h3>Iniciar sesión</h3>
              <label>Correo electrónico<input name="loginEmail" type="email" required placeholder="usuario@correo.com" /></label>
              <label>Contraseña<input name="loginPassword" type="password" required placeholder="Contraseña" /></label>
              <button className="primary-button" type="submit">Entrar</button>
            </form>
            <form className="auth-card" onSubmit={e => { e.preventDefault(); onRegister(e.target.registerName.value, e.target.registerEmail.value, e.target.registerPassword.value, e.target.registerRole.value || 'customer'); }}>
              <h3>Registrarse</h3>
              <label>Nombre<input name="registerName" type="text" required placeholder="Juan Pérez" /></label>
              <label>Correo<input name="registerEmail" type="email" required placeholder="cliente@mazapin.com" /></label>
              <label>Contraseña<input name="registerPassword" type="password" required placeholder="Contraseña segura" /></label>
              <div className="role-selector">
                <span className="role-label">¿Eres proveedor?</span>
                <label className="role-option">
                  <input name="registerRole" type="radio" value="customer" defaultChecked />
                  <span>Cliente</span>
                </label>
                <label className="role-option">
                  <input name="registerRole" type="radio" value="vendor" />
                  <span>Proveedor / mayorista</span>
                </label>
              </div>
              <button className="primary-button" type="submit">Crear cuenta</button>
            </form>
          </>
        ) : (
          <>
            <div className="session-card">
              <div className="session-status">
                <h3>Bienvenido, {currentUser.name}</h3>
                <span className="badge">{currentUser.role === 'vendor' ? 'Proveedor' : currentUser.role === 'admin' ? 'Administrador' : 'Cliente'}</span>
              </div>
              <p>Correo: {currentUser.email}</p>
              <p>Accede al dashboard, pedidos y control de tu wearable desde aquí.</p>
              <button className="logout-button" type="button" onClick={onLogout}>Cerrar sesión</button>
            </div>

            <div className="wearable-card">
              <h3>Wearable</h3>
              <p>{statusMessage}</p>
              <p><strong>Código de sincronización:</strong> {currentUser?.wearablePairingCode || 'Generando...'}</p>
              <p>Introduce este código en la app de tu reloj para vincularla con esta cuenta.</p>
              {wearableStatus?.lastSync && <p>Última sincronización: {new Date(wearableStatus.lastSync).toLocaleString('es-ES')}</p>}
              {wearableStatus?.battery != null && <p>Batería estimada: {wearableStatus.battery}%</p>}
              <p><strong>Sincronización segura:</strong> introduce el código de tu cuenta desde la app del reloj; la web no puede vincular un wearable sin ese código.</p>
              <div className="wearable-actions">
                {connected ? (
                  <button className="secondary-button" type="button" onClick={onUnpairWearable}>Desconectar wearable</button>
                ) : (
                  <button className="primary-button" type="button" onClick={onRefreshWearableStatus}>Comprobar estado</button>
                )}
                <button className="secondary-button" type="button" onClick={onRefreshWearableStatus}>Actualizar estado</button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
