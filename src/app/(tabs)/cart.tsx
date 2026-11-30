import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, Notice, Page, SectionTitle, palette } from '@/components/mobile-ui';
import { useApp } from '@/state/AppProvider';
import type { CartItem } from '@/lib/types';

export default function CartScreen() {
  const router = useRouter();
  const { cart, orders, user, cartTotal, refresh, loading, updateCartQuantity, removeFromCart, reserveItem, unreserveItem, checkout } = useApp();
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error'>('success');

  const runItemAction = async (id: string, action: () => Promise<void>, successMessage: string) => {
    setWorking(id);
    setMessage('');
    try {
      await action();
      setTone('success');
      setMessage(successMessage);
    } catch (error) {
      setTone('error');
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar el carrito.');
    } finally {
      setWorking(null);
    }
  };

  const updateQuantity = (item: CartItem, delta: number) => {
    const next = item.quantity + delta;
    if (next < 1) return;
    void runItemAction(item.id, () => updateCartQuantity(item, next), 'Cantidad actualizada.');
  };

  const onCheckout = () => {
    Alert.alert('Confirmar compra', '¿Quieres completar la compra de los productos que no están apartados?', [
      { text: 'Seguir comprando', style: 'cancel' },
      {
        text: 'Comprar',
        onPress: () => {
          setWorking('checkout');
          void checkout()
            .then(purchased => {
              setTone('success');
              setMessage(purchased.length ? `Compra completada: ${purchased.length} producto(s).` : 'No hay productos disponibles para comprar.');
            })
            .catch(error => {
              setTone('error');
              setMessage(error instanceof Error ? error.message : 'No se pudo completar la compra.');
            })
            .finally(() => setWorking(null));
        },
      },
    ]);
  };

  return (
    <Page title="Tu carrito" subtitle="Revisa cantidades, aparta productos o completa tu compra." refreshing={loading} onRefresh={() => { void refresh(); }}>
      {!user ? (
        <Card>
          <Text style={styles.body}>Inicia sesión para consultar tu carrito y comprar.</Text>
          <Button label="Ir a mi cuenta" onPress={() => router.push('/account')} />
        </Card>
      ) : user.role === 'admin' ? (
        <Notice>Las cuentas administradoras son de consulta y no pueden crear pedidos.</Notice>
      ) : null}
      {message ? <Notice tone={tone}>{message}</Notice> : null}
      {user && user.role !== 'admin' && cart.length ? (
        <>
          <View style={styles.items}>
            {cart.map(item => (
              <Card key={item.id} style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  {item.image ? <Image source={{ uri: item.image }} style={styles.image} /> : <View style={[styles.image, styles.fallback]}><Text style={styles.fallbackText}>🍬</Text></View>}
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.muted}>${Number(item.price).toFixed(2)} c/u · {item.stock} en inventario</Text>
                    <Text style={[styles.status, item.reserved ? styles.reserved : styles.available]}>{item.reserved ? 'Apartado' : 'En carrito'}</Text>
                  </View>
                </View>
                <View style={styles.itemActions}>
                  {!item.reserved ? (
                    <View style={styles.quantityControl}>
                      <Button label="−" compact kind="secondary" onPress={() => updateQuantity(item, -1)} disabled={working === item.id || item.quantity <= 1} />
                      <Text style={styles.quantity}>{item.quantity}</Text>
                      <Button label="+" compact kind="secondary" onPress={() => updateQuantity(item, 1)} disabled={working === item.id || item.quantity >= item.stock} />
                    </View>
                  ) : <Text style={styles.muted}>Cantidad: {item.quantity}</Text>}
                  <Text style={styles.lineTotal}>${(Number(item.price) * item.quantity).toFixed(2)}</Text>
                </View>
                <View style={styles.buttons}>
                  {item.reserved ? (
                    <Button label="Quitar apartado" kind="secondary" compact loading={working === item.id} onPress={() => { void runItemAction(item.id, () => unreserveItem(item.id), 'Apartado cancelado.'); }} style={styles.flex} />
                  ) : (
                    <Button label="Apartar" kind="secondary" compact loading={working === item.id} disabled={item.quantity > item.stock} onPress={() => { void runItemAction(item.id, () => reserveItem(item.id), 'Producto apartado correctamente.'); }} style={styles.flex} />
                  )}
                  <Button label="Eliminar" kind="danger" compact loading={working === item.id} onPress={() => { void runItemAction(item.id, () => removeFromCart(item.id), 'Producto eliminado del carrito.'); }} style={styles.flex} />
                </View>
              </Card>
            ))}
          </View>
          <Card style={styles.totalCard}>
            <View style={styles.totalRow}><Text style={styles.muted}>Subtotal de artículos no apartados</Text><Text style={styles.body}>${cart.filter(item => !item.reserved).reduce((sum, item) => sum + Number(item.price) * item.quantity, 0).toFixed(2)}</Text></View>
            <View style={styles.totalRow}><Text style={styles.totalLabel}>Total del carrito</Text><Text style={styles.total}>${cartTotal.toFixed(2)}</Text></View>
            <Text style={styles.muted}>Los artículos apartados ya se registraron como pedido.</Text>
            <Button label="Completar compra" loading={working === 'checkout'} disabled={!cart.some(item => !item.reserved)} onPress={onCheckout} />
          </Card>
        </>
      ) : user && user.role !== 'admin' ? <EmptyState title="Tu carrito está vacío" detail="Explora el catálogo y agrega algo delicioso." /> : null}

      {user ? (
        <>
          <SectionTitle detail={`${orders.length} pedidos`}>Pedidos recientes</SectionTitle>
          {orders.length ? orders.slice(0, 5).map(order => (
            <Card key={order.id} style={styles.orderCard}>
              <View style={styles.totalRow}><Text style={styles.itemTitle}>{order.title}</Text><Text style={styles.orderAmount}>${Number(order.amount).toFixed(2)}</Text></View>
              <Text style={styles.muted}>{order.quantity} unidad(es) · {order.orderType === 'wholesale' ? 'Mayoreo' : 'Menudeo'} · {order.date}</Text>
            </Card>
          )) : <Text style={styles.muted}>Todavía no tienes pedidos.</Text>}
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { color: palette.text, fontSize: 15, lineHeight: 22 },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  items: { gap: 13 },
  itemCard: { gap: 13 },
  itemHeader: { flexDirection: 'row', gap: 12 },
  image: { width: 74, height: 74, borderRadius: 13, backgroundColor: palette.raised },
  fallback: { justifyContent: 'center', alignItems: 'center' },
  fallbackText: { fontSize: 28 },
  itemInfo: { flex: 1, gap: 5 },
  itemTitle: { color: palette.text, fontSize: 15, fontWeight: '800' },
  status: { fontSize: 11, fontWeight: '800' },
  reserved: { color: palette.success },
  available: { color: palette.accent },
  itemActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quantityControl: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quantity: { color: palette.text, fontSize: 15, fontWeight: '800', minWidth: 18, textAlign: 'center' },
  lineTotal: { color: palette.accent, fontSize: 18, fontWeight: '900' },
  buttons: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  totalCard: { gap: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  totalLabel: { color: palette.text, fontSize: 14, fontWeight: '700' },
  total: { color: palette.accent, fontSize: 24, fontWeight: '900' },
  orderCard: { gap: 6 },
  orderAmount: { color: palette.accent, fontWeight: '900' },
});
