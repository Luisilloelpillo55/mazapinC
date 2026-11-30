import { useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Button, Card, Notice, Page, SectionTitle, palette } from '@/components/mobile-ui';
import { useApp } from '@/state/AppProvider';

export default function MoreScreen() {
  const router = useRouter();
  const { user } = useApp();

  return (
    <Page title="Más opciones" subtitle="Accesos útiles y ayuda.">
      {user?.role === 'admin' ? (
        <>
          <SectionTitle>Administración</SectionTitle>
          <Card style={styles.menuCard}>
            <Text style={styles.cardTitle}>Control total de la tienda</Text>
            <Text style={styles.muted}>Consulta ventas, usuarios, pedidos e inventario.</Text>
            <Button label="Dashboard" kind="secondary" onPress={() => router.push('/dashboard')} />
            <Button label="Gestionar catálogo y usuarios" onPress={() => router.push('/admin')} />
          </Card>
        </>
      ) : null}
      {user?.role === 'vendor' ? (
        <Card style={styles.menuCard}>
          <Text style={styles.cardTitle}>Portal de proveedor</Text>
          <Text style={styles.muted}>Consulta precios de mayoreo y gestiona tus reservas.</Text>
          <Button label="Abrir panel de proveedor" onPress={() => router.push('/vendor')} />
        </Card>
      ) : null}
      <Card style={styles.menuCard}>
        <Text style={styles.cardTitle}>Información</Text>
        <Text style={styles.muted}>Revisa las reglas de compra o ponte en contacto con el equipo.</Text>
        <Button label="Términos y condiciones" kind="secondary" onPress={() => router.push('/terms')} />
        <Button label="Contacto y soporte" kind="secondary" onPress={() => router.push('/contact')} />
      </Card>
      <Card style={styles.note}>
        <Text style={styles.noteTitle}>Diseñada para llevar</Text>
        <Text style={styles.muted}>Tu catálogo, carrito y cuenta te acompañan en cada dispositivo.</Text>
      </Card>
      {!user ? <Notice>Inicia sesión para consultar pedidos, apartar productos o abrir los paneles según tu rol.</Notice> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  menuCard: { gap: 10 },
  cardTitle: { color: palette.text, fontSize: 18, fontWeight: '800' },
  muted: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  note: { backgroundColor: '#142940' },
  noteTitle: { color: palette.accent, fontSize: 15, fontWeight: '900' },
});
