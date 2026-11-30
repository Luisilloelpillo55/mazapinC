import { StyleSheet, Text } from 'react-native';

import { Card, Page, palette } from '@/components/mobile-ui';

const terms = [
  ['1. Aceptación', 'Al acceder y usar Mazapin, aceptas cumplir con estas condiciones y con todas las políticas vigentes del sistema.'],
  ['2. Uso de la plataforma', 'La plataforma está destinada a la consulta, compra, reserva y administración de mazapanes y productos asociados. El uso indebido, la reproducción no autorizada o la manipulación del servicio no está permitido.'],
  ['3. Reservas y compra', 'Las reservas de productos están sujetas a disponibilidad y serán confirmadas por la plataforma conforme a la lógica de inventario y negocio del sistema.'],
  ['4. Propiedad intelectual', 'Todo el contenido visual, textual y funcional pertenece a Mazapin o a sus proveedores autorizados. Está prohibida la reproducción sin consentimiento.'],
  ['5. Modificaciones', 'La empresa puede actualizar estos términos y la experiencia de uso en cualquier momento para mejorar la calidad del servicio o cumplir con requisitos legales.'],
];

export default function TermsScreen() {
  return (
    <Page title="Términos y condiciones" subtitle="Reglas de uso de la tienda Mazapin.">
      <Text style={styles.intro}>Estos términos regulan el uso de la plataforma Mazapin y el ecosistema de compra, reserva y gestión de productos.</Text>
      {terms.map(([heading, body]) => (
        <Card key={heading}>
          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.body}>{body}</Text>
        </Card>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { color: palette.muted, fontSize: 14, lineHeight: 22 },
  heading: { color: palette.text, fontSize: 16, fontWeight: '800' },
  body: { color: palette.muted, fontSize: 14, lineHeight: 22 },
});
