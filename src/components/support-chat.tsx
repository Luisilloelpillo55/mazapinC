import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette } from '@/components/mobile-ui';
import type { Product } from '@/lib/types';
import { useApp } from '@/state/AppProvider';

type ChatRoute = '/catalog' | '/cart' | '/account' | '/contact';

interface ChatAction {
  label: string;
  route: ChatRoute;
}

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  action?: ChatAction;
}

const QUICK_PROMPTS = ['Ver productos', 'Ayuda con mi carrito', 'Mi cuenta y pedidos'];
const PRODUCT_QUERY_FILLER = new Set([
  'busco', 'cual', 'cuanto', 'cuesta', 'costo', 'costar', 'hay', 'la', 'las',
  'los', 'mas', 'producto', 'productos', 'precio', 'precios', 'quiero', 'sale',
  'sabor', 'tiene', 'tienen', 'un', 'una', 'vale', 'ver',
]);

export function SupportChat() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const { products, cart, online, user, wearableStatus } = useApp();
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const nextId = useRef(0);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    if (!messages.length) return;
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, [messages]);

  const createMessage = (
    sender: ChatMessage['sender'],
    text: string,
    action?: ChatAction,
  ): ChatMessage => ({
    id: String(nextId.current++),
    sender,
    text,
    ...(action ? { action } : {}),
  });

  const send = (text = draft) => {
    const question = text.trim();
    if (!question) return;

    const answer = getAnswer(question, {
      products,
      cartCount: cart.length,
      online,
      userName: user?.name,
      userRole: user?.role,
      wearableConnected: wearableStatus?.connected,
    });
    setMessages(current => [
      ...current,
      createMessage('user', question),
      createMessage('assistant', answer.text, answer.action),
    ]);
    setDraft('');
  };

  const openAction = (action: ChatAction) => {
    setVisible(false);
    router.push(action.route);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir ayuda de Mazapin"
        onPress={() => setVisible(true)}
        style={[styles.bubble, { bottom: Math.max(insets.bottom, 12) + 72 }]}>
        <Text style={styles.bubbleIcon}>?</Text>
        <View style={styles.bubbleDot} />
      </Pressable>

      <Modal
        animationType="fade"
        onRequestClose={() => setVisible(false)}
        statusBarTranslucent
        transparent
        visible={visible}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}>
          <View pointerEvents="none" style={styles.scrim} />
          <View
            style={[
              styles.panel,
              {
                bottom: Math.max(insets.bottom, 12) + 74,
                height: Math.min(height * 0.68, 560),
                maxWidth: 420,
                width: Math.min(width - 28, 420),
              },
            ]}>
            <View style={styles.header}>
              <View style={styles.assistantMark}><Text style={styles.assistantMarkText}>M</Text></View>
              <View style={styles.headerCopy}>
                <Text style={styles.title}>Ayuda Mazapin</Text>
                <Text style={styles.subtitle}>{online ? 'Asistente automático · disponible' : 'Modo sin conexión'}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar chat"
                hitSlop={12}
                onPress={() => setVisible(false)}
                style={styles.closeButton}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>

            <FlatList
              ref={listRef}
              contentContainerStyle={styles.messageList}
              data={messages}
              keyExtractor={item => item.id}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View style={styles.welcome}>
                  <Text style={styles.welcomeTitle}>¡Hola{user?.name ? `, ${user.name.split(' ')[0]}` : ''}! 👋</Text>
                  <Text style={styles.welcomeText}>
                    Puedo orientarte con el catálogo, carrito, cuenta y sincronización de wearable.
                  </Text>
                  {!online ? <Text style={styles.offlineHint}>La app detecta que no hay conexión; las consultas al servidor podrían no estar disponibles.</Text> : null}
                </View>
              }
              renderItem={({ item }) => (
                <View style={[styles.messageRow, item.sender === 'user' && styles.userRow]}>
                  <View style={[styles.message, item.sender === 'user' ? styles.userMessage : styles.assistantMessage]}>
                    <Text style={[styles.messageText, item.sender === 'user' && styles.userMessageText]}>{item.text}</Text>
                    {item.action ? (
                      <Pressable onPress={() => { if (item.action) openAction(item.action); }} style={styles.actionButton}>
                        <Text style={styles.actionText}>{item.action.label} ›</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              )}
            />

            <View style={styles.quickPrompts}>
              {QUICK_PROMPTS.map(prompt => (
                <Pressable key={prompt} onPress={() => send(prompt)} style={styles.prompt}>
                  <Text style={styles.promptText}>{prompt}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.composer}>
              <TextInput
                accessibilityLabel="Escribe tu pregunta"
                onChangeText={setDraft}
                onSubmitEditing={() => send()}
                placeholder="Escribe tu pregunta…"
                placeholderTextColor={palette.muted}
                returnKeyType="send"
                value={draft}
                style={styles.input}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enviar mensaje"
                disabled={!draft.trim()}
                onPress={() => send()}
                style={[styles.sendButton, !draft.trim() && styles.sendDisabled]}>
                <Text style={styles.sendText}>↑</Text>
              </Pressable>
            </View>
            <Text style={styles.disclaimer}>Ayuda automática basada en las funciones de la app.</Text>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

function getAnswer(
  question: string,
  context: {
    products: Product[];
    cartCount: number;
    online: boolean;
    userName?: string;
    userRole?: string;
    wearableConnected?: boolean;
  },
): { text: string; action?: ChatAction } {
  const normalized = normalize(question);
  const productTerms = normalized
    .split(/[^a-z0-9]+/)
    .filter(term => term.length > 2 && !PRODUCT_QUERY_FILLER.has(term));

  const matchingProducts = productTerms.length
    ? context.products.filter(product => {
      const searchableText = normalize(`${product.title} ${product.category} ${product.description}`);
      return searchableText.includes(normalized) || productTerms.every(term => searchableText.includes(term));
    })
    : [];
  if (matchingProducts.length) {
    const productsText = matchingProducts.slice(0, 3).map(product =>
      `${product.title}: $${Number(context.userRole === 'vendor' ? product.vendorPrice : product.price).toFixed(2)}, ${product.stock} disponible(s).`,
    ).join('\n');
    return {
      text: `${productsText}${context.online ? '' : '\n\nEstos son los últimos datos guardados y podrían no estar actualizados.'}\n\nPuedes abrir el catálogo para ver más detalles.`,
      action: { label: 'Abrir catálogo', route: '/catalog' },
    };
  }

  if (/producto|catalogo|mazapan|sabor|precio|cuanto|cuesta|costo|costar|vale|stock|disponible|comprar/.test(normalized)) {
    if (!context.online) {
      return {
        text: `Ahora mismo la app indica que no hay conexión. ${context.products.length ? `Conservo ${context.products.length} producto(s) del catálogo previamente cargado, pero inventario y compras requieren conexión.` : 'El catálogo no está disponible hasta recuperar la conexión.'}`,
        action: { label: 'Ver catálogo', route: '/catalog' },
      };
    }
    return {
      text: `Hay ${context.products.length} producto(s) cargados. Dime el nombre o la categoría que buscas y te compartiré precio e inventario.`,
      action: { label: 'Explorar catálogo', route: '/catalog' },
    };
  }

  if (/carrito|apart|reserva|pedido|compra|pagar/.test(normalized)) {
    return {
      text: context.userName
        ? `Tu carrito tiene ${context.cartCount} tipo(s) de producto. Desde allí puedes cambiar cantidades, apartar artículos y completar la compra.`
        : 'Para usar el carrito y crear pedidos, primero inicia sesión. Después podrás agregar productos, apartarlos o finalizar la compra.',
      action: { label: context.userName ? 'Ir al carrito' : 'Iniciar sesión', route: context.userName ? '/cart' : '/account' },
    };
  }

  if (/cuenta|sesion|iniciar|registro|contraseña|contrasena|perfil/.test(normalized)) {
    return {
      text: context.userName
        ? `Has iniciado sesión como ${context.userName}. En tu cuenta puedes revisar tus pedidos y las opciones de wearable.`
        : 'Puedes iniciar sesión o crear una cuenta desde la pantalla Cuenta. Las compras requieren una cuenta.',
      action: { label: 'Abrir cuenta', route: '/account' },
    };
  }

  if (/wearable|sincron|dispositivo|codigo|código/.test(normalized)) {
    return {
      text: context.wearableConnected
        ? 'El wearable aparece conectado. Desde Cuenta puedes consultar su estado y enviar una acción de prueba.'
        : 'Para vincular un wearable, abre Cuenta y usa el código de sincronización. La vinculación necesita conexión con el servicio de Mazapin.',
      action: { label: 'Ver wearable en Cuenta', route: '/account' },
    };
  }

  if (/conexion|conexión|internet|servidor|error|offline|sin red/.test(normalized)) {
    return {
      text: context.online
        ? 'La app indica que hay conexión. Si una operación falla, espera unos segundos y vuelve a intentar; los cambios del servidor requieren una respuesta confirmada.'
        : 'La app detecta que no hay conexión. El catálogo guardado puede seguir visible; compras y cambios del servidor deben esperar a recuperar la red.',
      action: { label: 'Ver catálogo', route: '/catalog' },
    };
  }

  if (/ayuda|contacto|problema|soporte|reclamo/.test(normalized)) {
    return {
      text: 'Puedo ayudarte a encontrar productos, orientarte con el carrito, tu cuenta o el wearable. Si necesitas soporte humano, abre la pantalla de contacto.',
      action: { label: 'Ir a Contacto', route: '/contact' },
    };
  }

  return {
    text: 'Puedo ayudarte con productos, precios, inventario, carrito, pedidos, cuenta o sincronización de wearable. ¿Sobre cuál necesitas información?',
  };
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    right: 18,
    zIndex: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  bubbleIcon: { color: palette.background, fontSize: 28, fontWeight: '900' },
  bubbleDot: { position: 'absolute', right: 4, top: 4, width: 11, height: 11, borderRadius: 6, backgroundColor: palette.success, borderWidth: 2, borderColor: palette.background },
  modalRoot: { flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, zIndex: 0, backgroundColor: 'rgba(0, 0, 0, 0.38)' },
  panel: {
    position: 'absolute',
    right: 14,
    zIndex: 1,
    overflow: 'hidden',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.background,
    elevation: 18,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, paddingVertical: 13, backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border },
  assistantMark: { width: 38, height: 38, borderRadius: 19, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  assistantMarkText: { color: palette.background, fontSize: 19, fontWeight: '900' },
  headerCopy: { flex: 1, gap: 2 },
  title: { color: palette.text, fontSize: 16, fontWeight: '800' },
  subtitle: { color: palette.muted, fontSize: 11 },
  closeButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: palette.muted, fontSize: 26, lineHeight: 28 },
  messageList: { padding: 14, gap: 12, flexGrow: 1, justifyContent: 'flex-end' },
  welcome: { padding: 13, borderRadius: 15, backgroundColor: palette.surface, gap: 8, alignSelf: 'flex-start', maxWidth: '90%' },
  welcomeTitle: { color: palette.text, fontSize: 17, fontWeight: '800' },
  welcomeText: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  offlineHint: { color: palette.danger, fontSize: 12, lineHeight: 17 },
  messageRow: { width: '100%', alignItems: 'flex-start' },
  userRow: { alignItems: 'flex-end' },
  message: { maxWidth: '88%', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 15, gap: 8 },
  assistantMessage: { backgroundColor: palette.surface, borderBottomLeftRadius: 4 },
  userMessage: { backgroundColor: '#55481f', borderBottomRightRadius: 4 },
  messageText: { color: palette.text, fontSize: 13, lineHeight: 19 },
  userMessageText: { color: '#fff8df' },
  actionButton: { alignSelf: 'flex-start', paddingTop: 4 },
  actionText: { color: palette.accent, fontSize: 13, fontWeight: '800' },
  quickPrompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 12, paddingTop: 7, paddingBottom: 8, borderTopWidth: 1, borderTopColor: palette.border },
  prompt: { borderWidth: 1, borderColor: palette.border, borderRadius: 15, paddingHorizontal: 10, paddingVertical: 7 },
  promptText: { color: palette.muted, fontSize: 11, fontWeight: '700' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, paddingLeft: 13, paddingRight: 5, minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface },
  input: { flex: 1, color: palette.text, fontSize: 14, paddingVertical: 9 },
  sendButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: palette.background, fontSize: 22, lineHeight: 24, fontWeight: '900' },
  disclaimer: { paddingTop: 6, paddingBottom: 8, textAlign: 'center', color: palette.muted, fontSize: 9 },
});
