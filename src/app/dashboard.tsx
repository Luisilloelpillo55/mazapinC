import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Metric, Notice, Page, SectionTitle, palette } from '@/components/mobile-ui';
import { useApp } from '@/state/AppProvider';

export default function DashboardScreen() {
  const router = useRouter();
  const { user, systemStatus, users, orders, wearableStatus, salesReport, products, refresh, loading, error: syncError } = useApp();
  const [error, setError] = useState('');
  if (user?.role !== 'admin') {
    return <Page title="Dashboard" subtitle="Acceso exclusivo para administradores."><Notice tone="error">Inicia sesión con una cuenta administradora para consultar este panel.</Notice><Button label="Ir a mi cuenta" onPress={() => router.replace('/account')} /></Page>;
  }

  return (
    <Page title="Dashboard" subtitle="Ventas, inventario y actividad de Mazapin." refreshing={loading} onRefresh={() => { void refresh().catch(reason => setError(reason instanceof Error ? reason.message : 'No se pudo actualizar.')); }}>
      {syncError ? <Notice tone="error">{syncError}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <View style={styles.metrics}>
        <Metric label="Facturación total" value={`$${Number(systemStatus?.totalRevenue || 0).toFixed(2)}`} accent />
        <Metric label="Usuarios registrados" value={users.length} />
        <Metric label="Wearables conectados" value={wearableStatus?.connectedWearables || 0} />
        <Metric label="Productos disponibles" value={systemStatus?.productCount ?? products.length} />
        <Metric label="Pedidos registrados" value={systemStatus?.orderCount ?? orders.length} />
        <Metric label="Pedidos recientes" value={orders.length} />
      </View>
      <View style={styles.quickActions}>
        <Button label="Administrar catálogo" onPress={() => router.push('/admin')} style={styles.action} />
        <Button label="Actualizar datos" kind="secondary" loading={loading} onPress={() => { void refresh(); }} style={styles.action} />
      </View>
      <SectionTitle>Ventas por categoría</SectionTitle>
      {salesReport.length ? salesReport.map(row => (
        <Card key={row.category} style={styles.reportRow}>
          <View style={styles.reportTop}><Text style={styles.reportTitle}>{row.category}</Text><Text style={styles.reportAmount}>${Number(row.totalAmount).toFixed(2)}</Text></View>
          <Text style={styles.muted}>{row.orderCount} pedido(s)</Text>
        </Card>
      )) : <Text style={styles.muted}>No hay ventas registradas para agrupar.</Text>}
      <SectionTitle detail={`${orders.length} pedidos`}>Pedidos recientes</SectionTitle>
      {orders.length ? orders.slice(0, 20).map(order => (
        <Card key={order.id} style={styles.orderRow}>
          <View style={styles.reportTop}><Text style={styles.reportTitle} numberOfLines={1}>{order.title}</Text><Text style={styles.reportAmount}>${Number(order.amount).toFixed(2)}</Text></View>
          <Text style={styles.muted}>{order.date} · {order.quantity} unidad(es) · {order.method} · {order.orderType === 'wholesale' ? 'Mayoreo' : 'Menudeo'}</Text>
        </Card>
      )) : <EmptyState title="Aún no hay pedidos" detail="Los pedidos y reservas aparecerán en este panel." />}
    </Page>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  quickActions: { gap: 9 },
  action: { flex: 1 },
  reportRow: { gap: 5 },
  reportTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  reportTitle: { color: palette.text, fontSize: 14, fontWeight: '800', flex: 1 },
  reportAmount: { color: palette.accent, fontSize: 15, fontWeight: '900' },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  orderRow: { gap: 6 },
});
