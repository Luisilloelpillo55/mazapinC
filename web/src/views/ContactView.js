import React from 'react';

export const ContactView = () => (
  <section className="contact-page" aria-label="Contacto">
    <div className="section-header">
      <p className="section-eyebrow">Contacto</p>
      <h2>Hablemos con Mazapin</h2>
      <p className="section-subtitle">
        Si tienes dudas sobre pedidos, reservas, soporte técnico o integración wearable, utiliza este formulario o escríbenos directamente.
      </p>
    </div>

    <div className="contact-meta">
      <span>📧 soporte@mazapin.local</span>
      <span>📞 +52 000 000 0000</span>
      <span>📍 Ciudad de México, MX</span>
    </div>

    <form className="contact-form">
      <label>
        Nombre
        <input type="text" placeholder="Tu nombre" />
      </label>
      <label>
        Correo electrónico
        <input type="email" placeholder="tuemail@ejemplo.com" />
      </label>
      <label>
        Mensaje
        <textarea placeholder="Escribe tu consulta o solicitud..." />
      </label>
      <button type="submit" className="policy-button">Enviar mensaje</button>
    </form>
  </section>
);
