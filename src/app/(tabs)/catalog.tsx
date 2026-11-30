import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Chip, EmptyState, Notice, Page, ProductCard, SectionTitle, TextField, palette } from '@/components/mobile-ui';
import type { Product } from '@/lib/types';
import { useApp } from '@/state/AppProvider';

export default function CatalogScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ productId?: string }>();
  const { products, user, favorites, reservedCount, toggleFavorite, addToCart, reserveProduct, refresh, loading, error } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Todas');
  const [selected, setSelected] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const categories = useMemo(() => ['Todas', ...new Set(products.map(product => product.category)), 'Favoritos'], [products]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return products.filter(product => {
      const matchesQuery = !normalized || `${product.title} ${product.description} ${product.category}`.toLocaleLowerCase().includes(normalized);
      return matchesQuery && (category === 'Todas' || (category === 'Favoritos' ? favorites.includes(product.id) : product.category === category));
    });
  }, [category, favorites, products, query]);

  const selectedProduct = selected || (params.productId ? products.find(item => item.id === params.productId) || null : null);

  const closeDetails = () => {
    setSelected(null);
    setQuantity(1);
    if (params.productId) router.replace('/catalog');
  };

  const onAdd = async (productId: string, amount = 1) => {
    setMessage('');
    try {
      await addToCart(productId, amount);
      setMessage('Agregado al carrito.');
      closeDetails();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo agregar el producto.');
    }
  };

  const onReserve = async () => {
    if (!selectedProduct) return;
    setWorking(true);
    setMessage('');
    try {
      await reserveProduct(selectedProduct.id, quantity);
      setMessage('Producto apartado correctamente.');
      closeDetails();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo apartar el producto.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <Page title="Catálogo" subtitle="Encuentra tu próximo favorito." refreshing={loading} onRefresh={() => { void refresh(); }}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <TextField label="Buscar productos" value={query} onChangeText={setQuery} placeholder="Mazapán clásico…" returnKeyType="search" />
      <Card style={styles.summary}>
        <Text style={styles.summaryText}>♥  {favorites.length} favoritos guardados</Text>
        <Text style={styles.summaryText}>▣  {reservedCount} unidades apartadas</Text>
      </Card>
      <SectionTitle detail={`${filtered.length} productos`}>Categorías</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryList}>
        {categories.map(item => <Chip key={item} label={item} selected={category === item} onPress={() => setCategory(item)} />)}
      </ScrollView>
      {message ? <Notice tone={message.includes('Agregado') ? 'success' : 'error'}>{message}</Notice> : null}
      {filtered.length ? (
        <View style={styles.productList}>
          {filtered.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              price={user?.role === 'vendor' ? product.vendorPrice : product.price}
              favorite={favorites.includes(product.id)}
              onFavorite={() => { void toggleFavorite(product.id); }}
              onAdd={() => { void onAdd(product.id); }}
              onDetails={() => { setSelected(product); setMessage(''); }}
            />
          ))}
        </View>
      ) : <EmptyState title="No encontramos ese producto" detail={products.length ? 'Prueba otro nombre o categoría.' : 'Conecta el backend para cargar el catálogo.'} />}

      <Modal visible={Boolean(selectedProduct)} transparent animationType="slide" onRequestClose={closeDetails}>
        <View style={styles.modalScrim}>
          <Card style={[styles.modalCard, { paddingBottom: Math.max(32, insets.bottom + 16) }]}>
            <View style={styles.modalHandle} />
            {selectedProduct?.image ? <Image source={{ uri: selectedProduct.image }} style={styles.modalImage} contentFit="cover" /> : null}
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleArea}>
                <Text style={styles.modalCategory}>{selectedProduct?.category}</Text>
                <Text style={styles.modalTitle}>{selectedProduct?.title}</Text>
              </View>
              <Pressable accessibilityLabel="Cerrar detalles" onPress={closeDetails}><Text style={styles.closeText}>✕</Text></Pressable>
            </View>
            <Text style={styles.modalDescription}>{selectedProduct?.description}</Text>
            <View style={styles.priceRow}>
              <Text style={styles.modalPrice}>${Number(user?.role === 'vendor' ? selectedProduct?.vendorPrice : selectedProduct?.price || 0).toFixed(2)}</Text>
              <Text style={styles.stockText}>Inventario: {selectedProduct?.stock ?? 0}</Text>
            </View>
            <View style={styles.quantityRow}>
              <Text style={styles.quantityLabel}>Cantidad</Text>
              <View style={styles.stepper}>
                <Pressable style={styles.stepButton} onPress={() => setQuantity(value => Math.max(1, value - 1))}><Text style={styles.stepText}>−</Text></Pressable>
                <Text style={styles.quantityValue}>{quantity}</Text>
                <Pressable style={styles.stepButton} onPress={() => setQuantity(value => Math.min(selectedProduct?.stock ?? 99, value + 1))}><Text style={styles.stepText}>+</Text></Pressable>
              </View>
            </View>
            <View style={styles.modalActions}>
              <Button label="Seguir comprando" kind="secondary" onPress={closeDetails} style={styles.actionButton} />
              {user?.role === 'admin' ? (
                <Button label="Administrar" onPress={() => { closeDetails(); router.push('/admin'); }} style={styles.actionButton} />
              ) : (
                <Button label="Agregar al carrito" onPress={() => { if (selectedProduct) void onAdd(selectedProduct.id, quantity); }} disabled={!selectedProduct || selectedProduct.stock < 1} style={styles.actionButton} />
              )}
            </View>
            {user && user.role !== 'admin' ? <Button label={user.role === 'vendor' ? 'Reservar mayoreo' : 'Apartar producto'} kind="secondary" loading={working} disabled={!selectedProduct || selectedProduct.stock < 1 || quantity > selectedProduct.stock} onPress={() => { void onReserve(); }} /> : null}
            {user?.role === 'admin' ? <Notice>Las cuentas administradoras pueden consultar el catálogo, pero no pueden comprar.</Notice> : null}
          </Card>
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  categoryList: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  summaryText: { color: palette.muted, fontSize: 12, fontWeight: '700' },
  productList: { gap: 14 },
  modalScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' },
  modalCard: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, padding: 20, paddingBottom: 32, maxHeight: '92%' },
  modalHandle: { width: 44, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: palette.muted, marginBottom: 4 },
  modalImage: { width: '100%', height: 175, borderRadius: 14, backgroundColor: palette.raised },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  modalTitleArea: { flex: 1, gap: 5 },
  modalCategory: { color: palette.accent, textTransform: 'uppercase', fontSize: 12, fontWeight: '800' },
  modalTitle: { color: palette.text, fontSize: 23, fontWeight: '900' },
  modalDescription: { color: palette.muted, fontSize: 14, lineHeight: 21 },
  closeText: { color: palette.text, fontSize: 22, padding: 4 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalPrice: { color: palette.accent, fontSize: 24, fontWeight: '900' },
  stockText: { color: palette.muted, fontSize: 13 },
  quantityRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quantityLabel: { color: palette.text, fontSize: 14, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: palette.raised, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: palette.text, fontSize: 21, fontWeight: '800' },
  quantityValue: { color: palette.text, fontSize: 16, fontWeight: '800', minWidth: 22, textAlign: 'center' },
  modalActions: { flexDirection: 'row', gap: 8 },
  actionButton: { flex: 1 },
});
