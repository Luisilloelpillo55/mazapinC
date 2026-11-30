import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Notice, Page, SectionTitle, TextField, palette } from '@/components/mobile-ui';
import { useApp } from '@/state/AppProvider';

export default function VendorScreen() {
  const { user, products, orders, reserveProduct, refresh, loading } = useApp();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [working, setWorking] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (user?.role !== 'vendor') {
    return <Page title="Portal de proveedor" subtitle="Acceso para cuentas de proveedor."><Notice tone="error">Inicia sesión con una cuenta de proveedor para continuar.</Notice></Page>;
  }

  const handleReserve = async (productId: string) => {
    const amount = Number(quantities[productId] || 1);
    setWorking(productId);
    setMessage('');
    setError('');
    try {
      await reserveProduct(productId, amount);
      setMessage('La reserva de mayoreo se registró correctamente.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo reservar el producto.');
    } finally {
      setWorking('');
    }
  };

  return (
    <Page title="Proveedor" subtitle="Precios mayoristas y apartados de inventario." refreshing={loading} onRefresh={() => { void refresh(); }}>
      {message ? <Notice tone="success">{message}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <SectionTitle detail={`${products.length} disponibles`}>Disponibilidad de inventario</SectionTitle>
      {products.length ? products.map(product => (
        <Card key={product.id} style={styles.product}>
          {product.image ? <Image source={{ uri: product.image }} style={styles.image} /> : null}
          <Text style={styles.title}>{product.title}</Text>
          <Text style={styles.muted}>{product.description}</Text>
          <View style={styles.row}><Text style={styles.price}>${Number(product.vendorPrice).toFixed(2)} / unidad</Text><Text style={styles.muted}>{product.stock} disponibles</Text></View>
          <TextField
            label="Cantidad de reserva"
            value={quantities[product.id] || '1'}
            onChangeText={value => setQuantities(current => ({ ...current, [product.id]: value.replace(/\D/g, '') }))}
            keyboardType="number-pad"
            placeholder="1"
          />
          <Button
            label="Reservar mayoreo"
            loading={working === product.id}
            disabled={product.stock < 1 || !Number(quantities[product.id] || 1) || Number(quantities[product.id] || 1) > product.stock}
            onPress={() => { void handleReserve(product.id); }}
          />
        </Card>
      )) : <EmptyState title="Inventario no disponible" detail="Conecta el backend para consultar productos." />}
      <SectionTitle>Reservas y pedidos recientes</SectionTitle>
      {orders.length ? orders.slice(0, 20).map(order => (
        <Card key={order.id} style={styles.order}>
          <View style={styles.row}><Text style={styles.title} numberOfLines={1}>{order.title}</Text><Text style={styles.price}>{order.quantity}</Text></View>
          <Text style={styles.muted}>{order.date} · {order.orderType || 'Mayoreo'} · ${Number(order.amount).toFixed(2)}</Text>
        </Card>
      )) : <EmptyState title="Aún no hay reservas" detail="Tus pedidos mayoristas aparecerán aquí." />}
    </Page>
  );
}

const styles = StyleSheet.create({
  product: { gap: 10 },
  image: { width: '100%', height: 150, borderRadius: 13, backgroundColor: palette.raised },
  title: { color: palette.text, fontSize: 16, fontWeight: '800', flex: 1 },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  price: { color: palette.accent, fontSize: 15, fontWeight: '900' },
  order: { gap: 6 },
});
