import { Link, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Chip, EmptyState, Metric, Notice, Page, ProductCard, SectionTitle, TextField, palette } from '@/components/mobile-ui';
import type { SearchResponse } from '@/lib/types';
import { useApp } from '@/state/AppProvider';

export default function HomeScreen() {
  const router = useRouter();
  const { products, user, online, systemStatus, loading, error, favorites, orders, cart, refresh, toggleFavorite, addToCart, searchWeb, eventMessage, clearEventMessage } = useApp();
  const [catalogQuery, setCatalogQuery] = useState('');
  const [clock, setClock] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [webResults, setWebResults] = useState<SearchResponse['hits']>([]);
  const [webError, setWebError] = useState('');
  const [message, setMessage] = useState('');
  const suggestions = useMemo(() => products.slice(0, 3), [products]);
  const productMatches = useMemo(() => {
    const normalized = catalogQuery.trim().toLocaleLowerCase();
    return (normalized ? products.filter(product => `${product.title} ${product.description} ${product.category}`.toLocaleLowerCase().includes(normalized)) : products).slice(0, 4);
  }, [catalogQuery, products]);

  useEffect(() => {
    const interval = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);
  const pendingOrders = orders.length;

  const runSearch = async () => {
    if (!query.trim()) {
      setWebError('Escribe qué te gustaría buscar.');
      return;
    }
    try {
      const result = await searchWeb(query);
      setWebResults(result.hits);
      setWebError(result.hits.length ? '' : 'No encontramos resultados externos. Prueba con otro término.');
    } catch (error) {
      setWebError(error instanceof Error ? error.message : 'No se pudo buscar.');
    }
  };

  const addProduct = async (productId: string) => {
    setMessage('');
    try {
      await addToCart(productId, 1);
      setMessage('Producto agregado al carrito.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo agregar el producto.');
    }
  };

  return (
    <Page
      title="Hola, Mazapin"
      subtitle={user ? `Qué gusto verte, ${user.name}.` : 'Un antojo rico empieza aquí.'}
      right={<Text style={styles.clock}>{clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>}
      refreshing={loading}
      onRefresh={() => { void refresh(); }}>
      {!online ? <Notice tone="error">Estás sin conexión. Mostramos el catálogo guardado; las compras y cambios necesitan internet.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {eventMessage ? <Pressable onPress={clearEventMessage}><Notice tone="success">{eventMessage} · Toca para descartar.</Notice></Pressable> : null}
      <Card style={styles.hero}>
        <View style={styles.heroBadge}><Text style={styles.heroEmoji}>🍬</Text><Chip label="HECHO CON CARIÑO" selected /></View>
        <Text style={styles.heroTitle}>El sabor que{"\n"}te hace volver.</Text>
        <Text style={styles.heroCopy}>Descubre mazapanes clásicos, especiales y premium, hechos para compartir.</Text>
        <Button label="Explorar catálogo" onPress={() => router.push('/catalog')} />
      </Card>

      <View style={styles.metricRow}>
        <Metric label="Productos" value={products.length} />
        <Metric label="En tu carrito" value={cart.reduce((sum, item) => sum + item.quantity, 0)} accent />
        <Metric label="Pedidos" value={pendingOrders} />
      </View>
      {user?.role === 'admin' ? (
        <Card style={styles.adminSummary}>
          <Text style={styles.adminLabel}>RESUMEN DE LA TIENDA</Text>
          <View style={styles.adminNumbers}>
            <View><Text style={styles.adminNumber}>{systemStatus?.productCount ?? products.length}</Text><Text style={styles.statusDetail}>Productos</Text></View>
            <View><Text style={styles.adminNumber}>{systemStatus?.orderCount ?? orders.length}</Text><Text style={styles.statusDetail}>Pedidos</Text></View>
            <View><Text style={styles.adminNumber}>${Number(systemStatus?.totalRevenue || 0).toFixed(2)}</Text><Text style={styles.statusDetail}>Ingresos</Text></View>
          </View>
        </Card>
      ) : null}

      <Card style={styles.statusCard}>
        <View style={styles.statusDot} />
        <View style={styles.statusCopy}>
          <Text style={styles.statusTitle}>{!online ? 'Modo sin conexión' : systemStatus ? 'API conectada' : 'API no disponible'}</Text>
          <Text style={styles.statusDetail}>
            {systemStatus
              ? `${systemStatus.productCount ?? products.length} productos · ${systemStatus.orderCount ?? orders.length} pedidos`
              : error || 'Verifica que el gateway esté activo en el puerto 4000.'}
          </Text>
        </View>
        {user?.role === 'admin' ? <Pressable onPress={() => router.push('/dashboard')}><Text style={styles.statusLink}>Panel ›</Text></Pressable> : null}
      </Card>

      <View style={styles.sectionRow}><SectionTitle>Los favoritos de la casa</SectionTitle><Pressable onPress={() => router.push('/catalog')}><Text style={styles.seeAll}>Ver todos ›</Text></Pressable></View>
      {message ? <Notice tone={message.includes('agregado') ? 'success' : 'error'}>{message}</Notice> : null}
      {suggestions.length ? (
        <View style={styles.productList}>
          {suggestions.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              price={user?.role === 'vendor' ? product.vendorPrice : product.price}
              favorite={favorites.includes(product.id)}
              onFavorite={() => { void toggleFavorite(product.id); }}
              onAdd={() => { void addProduct(product.id); }}
              onDetails={() => router.push(`/catalog?productId=${encodeURIComponent(product.id)}`)}
            />
          ))}
        </View>
      ) : <EmptyState title="Preparando el mostrador" detail="Cuando el backend esté conectado, aquí verás los productos disponibles." />}

      <Card style={styles.searchCard}>
        <SectionTitle>Buscar en el catálogo</SectionTitle>
        <TextField label="Nombre, categoría o descripción" value={catalogQuery} onChangeText={setCatalogQuery} placeholder="Busca mazapán clásico…" returnKeyType="search" />
        {productMatches.map(product => (
          <Pressable key={product.id} style={styles.webResult} onPress={() => router.push({ pathname: '/catalog', params: { productId: product.id } })}>
            <View style={styles.suggestionCopy}>
              <Text style={styles.webResultTitle}>{product.title}</Text>
              <Text style={styles.statusDetail}>{product.category} · ${Number(user?.role === 'vendor' ? product.vendorPrice : product.price).toFixed(2)}</Text>
            </View>
            <Text style={styles.statusLink}>Ver</Text>
          </Pressable>
        ))}
        {!productMatches.length ? <Text style={styles.statusDetail}>No hay coincidencias en el catálogo local.</Text> : null}
        <Button label="Abrir catálogo" kind="secondary" onPress={() => router.push('/catalog')} />
      </Card>

      <Card style={styles.searchCard}>
        <SectionTitle>Buscar en la web</SectionTitle>
        <Text style={styles.statusDetail}>Encuentra ideas, recetas y productos relacionados.</Text>
        <TextField label="Búsqueda" value={query} onChangeText={setQuery} placeholder="Ej. postres con mazapán" returnKeyType="search" onSubmitEditing={() => { void runSearch(); }} />
        <Button label="Buscar en internet" kind="secondary" onPress={() => { void runSearch(); }} />
        {webError ? <Notice tone="info">{webError}</Notice> : null}
        {webResults.map((item, index) => (
          <Pressable key={`${item.title}-${index}`} style={styles.webResult} onPress={() => { if (item.url) void Linking.openURL(item.url); }}>
            <Text style={styles.webResultTitle}>{item.title}</Text>
            <Text style={styles.statusDetail}>{item.description}</Text>
          </Pressable>
        ))}
      </Card>

      <View style={styles.footerLinks}>
        <Link href="/terms" style={styles.footerLink}>Términos y condiciones</Link>
        <Link href="/contact" style={styles.footerLink}>Contacto</Link>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 20, gap: 12, backgroundColor: '#142940' },
  clock: { color: palette.accent, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  heroBadge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroEmoji: { fontSize: 34 },
  heroTitle: { color: palette.text, fontSize: 34, fontWeight: '900', lineHeight: 39 },
  heroCopy: { color: palette.muted, fontSize: 14, lineHeight: 20, maxWidth: 300 },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statusCard: { flexDirection: 'row', alignItems: 'center' },
  statusDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: palette.success },
  statusCopy: { flex: 1, gap: 3 },
  statusTitle: { color: palette.text, fontWeight: '800', fontSize: 14 },
  statusDetail: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  statusLink: { color: palette.accent, fontWeight: '800' },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  seeAll: { color: palette.accent, fontSize: 13, fontWeight: '800' },
  productList: { gap: 14 },
  searchCard: { gap: 12 },
  suggestionCopy: { flex: 1, gap: 4 },
  adminSummary: { backgroundColor: '#142940' },
  adminLabel: { color: palette.accent, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  adminNumbers: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  adminNumber: { color: palette.text, fontSize: 17, fontWeight: '900' },
  webResult: { padding: 12, backgroundColor: palette.raised, borderRadius: 12, gap: 5 },
  webResultTitle: { color: palette.text, fontSize: 14, fontWeight: '700' },
  footerLinks: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 18, paddingVertical: 8 },
  footerLink: { color: palette.accent, fontSize: 12, fontWeight: '700' },
});
