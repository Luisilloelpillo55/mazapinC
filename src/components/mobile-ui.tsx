import { Image } from 'expo-image';
import { type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Product } from '@/lib/types';

export const palette = {
  background: '#071321',
  surface: '#102133',
  raised: '#172c40',
  border: '#284056',
  text: '#f5f7fa',
  muted: '#adbac8',
  accent: '#f1c75b',
  success: '#8ad5a7',
  danger: '#ff8f86',
  blue: '#8bc5ff',
};

export function Page({
  title,
  subtitle,
  children,
  right,
  contentStyle,
  refreshing = false,
  onRefresh,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  right?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
}>) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.pageHeading}>
          <View style={styles.headingCopy}>
            <Text style={styles.eyebrow}>MAZAPIN · TIENDA LOCAL</Text>
            <Text style={styles.pageTitle}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.accent} colors={[palette.accent]} /> : undefined}
          contentContainerStyle={[styles.page, contentStyle]}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function SectionTitle({ children, detail }: PropsWithChildren<{ detail?: string }>) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled = false,
  loading = false,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[`button_${kind}`],
        compact && styles.buttonCompact,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}>
      {loading ? <ActivityIndicator color={kind === 'primary' ? palette.background : palette.text} /> : null}
      <Text style={[styles.buttonText, kind === 'primary' && styles.buttonTextPrimary]}>
        {loading ? 'Procesando…' : label}
      </Text>
    </Pressable>
  );
}

export function TextField({
  label,
  multiline = false,
  containerStyle,
  ...props
}: TextInputProps & { label: string; containerStyle?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={palette.muted}
        selectionColor={palette.accent}
        {...props}
        multiline={multiline}
        style={[styles.input, multiline && styles.textArea, props.style]}
      />
    </View>
  );
}

export function Notice({
  children,
  tone = 'info',
}: PropsWithChildren<{ tone?: 'info' | 'success' | 'error' }>) {
  return (
    <View style={[styles.notice, styles[`notice_${tone}`]]}>
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export function Chip({
  label,
  selected = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const content = <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>;
  if (!onPress) return <View style={[styles.chip, selected && styles.chipSelected]}>{content}</View>;
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      {content}
    </Pressable>
  );
}

export function ProductCard({
  product,
  price,
  favorite,
  onFavorite,
  onAdd,
  onDetails,
}: {
  product: Product;
  price: number;
  favorite: boolean;
  onFavorite: () => void;
  onAdd: () => void;
  onDetails: () => void;
}) {
  return (
    <Card style={styles.productCard}>
      <View style={styles.productTop}>
        <Pressable onPress={onDetails} accessibilityRole="button" style={styles.productImageWrap}>
          {product.image ? (
            <Image source={{ uri: product.image }} style={styles.productImage} contentFit="cover" />
          ) : (
            <View style={[styles.productImage, styles.imageFallback]}>
              <Text style={styles.fallbackEmoji}>🍬</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          onPress={onFavorite}
          accessibilityRole="button"
          accessibilityLabel={favorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
          style={styles.favoriteButton}>
          <Text style={styles.favoriteText}>{favorite ? '♥' : '♡'}</Text>
        </Pressable>
      </View>
      <View style={styles.productInfo}>
        <View style={styles.rowBetween}>
          <Text style={styles.category}>{product.category}</Text>
          {product.badge ? <Chip label={product.badge} /> : null}
        </View>
        <Text style={styles.productTitle} numberOfLines={1}>{product.title}</Text>
        <Text style={styles.productDescription} numberOfLines={2}>{product.description}</Text>
        <View style={styles.rowBetween}>
          <Text style={styles.productPrice}>${Number(price).toFixed(2)}</Text>
          <Text style={styles.stockLabel}>{product.stock} disponibles</Text>
        </View>
        <View style={styles.productActions}>
          <Button label="Detalles" kind="secondary" compact onPress={onDetails} style={styles.flexButton} />
          <Button label="Agregar" compact onPress={onAdd} style={styles.flexButton} disabled={product.stock < 1} />
        </View>
      </View>
    </Card>
  );
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <Card style={styles.emptyState}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.subtitle}>{detail}</Text>
    </Card>
  );
}

export function Metric({ label, value, accent = false }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <Card style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, accent && styles.metricAccent]}>{value}</Text>
    </Card>
  );
}

export function InlineLink({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.inlineLink}>
      <Text style={styles.inlineLinkText}>{label}  ›</Text>
    </Pressable>
  );
}

export const commonStyles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  gap: { gap: 12 },
  flexGrow: { flexGrow: 1 },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexButton: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: palette.background },
  scroll: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 28, gap: 18 },
  pageHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, backgroundColor: palette.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border },
  headingCopy: { flex: 1, gap: 3 },
  eyebrow: { color: palette.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  pageTitle: { color: palette.text, fontSize: 28, fontWeight: '800' },
  subtitle: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: palette.text, fontSize: 18, fontWeight: '800' },
  sectionDetail: { color: palette.muted, fontSize: 12 },
  card: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 15, gap: 12 },
  button: { minHeight: 46, borderRadius: 13, paddingHorizontal: 15, paddingVertical: 11, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  buttonCompact: { minHeight: 38, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 11 },
  button_primary: { backgroundColor: palette.accent },
  button_secondary: { backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.border },
  button_danger: { backgroundColor: '#492b30', borderWidth: 1, borderColor: '#714047' },
  button_ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: palette.border },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: palette.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  buttonTextPrimary: { color: palette.background },
  pressed: { opacity: 0.76 },
  field: { gap: 7 },
  fieldLabel: { color: palette.muted, fontSize: 13, fontWeight: '700' },
  input: { minHeight: 48, backgroundColor: palette.background, borderColor: palette.border, borderWidth: 1, borderRadius: 12, color: palette.text, paddingHorizontal: 13, paddingVertical: 11, fontSize: 15 },
  textArea: { minHeight: 96, textAlignVertical: 'top' },
  notice: { borderRadius: 12, borderWidth: 1, padding: 12 },
  notice_info: { backgroundColor: '#142c43', borderColor: '#315575' },
  notice_success: { backgroundColor: '#17372c', borderColor: '#3e7559' },
  notice_error: { backgroundColor: '#42262d', borderColor: '#76414a' },
  noticeText: { color: palette.text, fontSize: 13, lineHeight: 19 },
  chip: { alignSelf: 'flex-start', borderRadius: 99, backgroundColor: palette.raised, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: palette.border },
  chipSelected: { backgroundColor: palette.accent, borderColor: palette.accent },
  chipText: { color: palette.muted, fontSize: 11, fontWeight: '700' },
  chipTextSelected: { color: palette.background },
  productCard: { padding: 0, overflow: 'hidden' },
  productTop: { position: 'relative' },
  productImageWrap: { width: '100%' },
  productImage: { width: '100%', height: 156, backgroundColor: palette.raised },
  imageFallback: { justifyContent: 'center', alignItems: 'center' },
  fallbackEmoji: { fontSize: 42 },
  favoriteButton: { position: 'absolute', right: 11, top: 11, width: 38, height: 38, borderRadius: 20, backgroundColor: '#071321dd', justifyContent: 'center', alignItems: 'center' },
  favoriteText: { color: '#ff7b82', fontSize: 23, fontWeight: '700' },
  productInfo: { padding: 14, gap: 9 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  category: { color: palette.accent, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  productTitle: { color: palette.text, fontSize: 17, fontWeight: '800' },
  productDescription: { color: palette.muted, fontSize: 12, lineHeight: 17, minHeight: 34 },
  productPrice: { color: palette.accent, fontSize: 19, fontWeight: '900' },
  stockLabel: { color: palette.muted, fontSize: 11 },
  productActions: { flexDirection: 'row', gap: 8 },
  emptyState: { alignItems: 'center', padding: 24 },
  emptyTitle: { color: palette.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  metric: { flex: 1, minWidth: '44%', padding: 14 },
  metricLabel: { color: palette.muted, fontSize: 12, fontWeight: '700' },
  metricValue: { color: palette.text, fontSize: 22, fontWeight: '900' },
  metricAccent: { color: palette.accent },
  inlineLink: { paddingVertical: 5 },
  inlineLinkText: { color: palette.accent, fontSize: 14, fontWeight: '700' },
});
