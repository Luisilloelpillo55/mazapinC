import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Chip, Metric, Notice, Page, TextField, palette } from '@/components/mobile-ui';
import { API_BASE_URL } from '@/lib/api';
import { useApp } from '@/state/AppProvider';

export default function AccountScreen() {
  const router = useRouter();
  const {
    user, orders, cart, wearableStatus, login, register, logout, regenerateWearableCode,
    pairWearable, unpairWearable, refreshWearableStatus, sendWearableAction, error: syncError,
  } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'customer' | 'vendor'>('customer');
  const [pairingCode, setPairingCode] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    setWorking(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password, role);
      setPassword('');
      setMessage(mode === 'login' ? '¡Bienvenido de nuevo!' : 'Tu cuenta ya está lista.');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'No se pudo completar la solicitud.');
    } finally {
      setWorking(false);
    }
  };

  const perform = async (action: () => Promise<unknown>, success: string) => {
    setWorking(true);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(success);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'No se pudo completar la solicitud.');
    } finally {
      setWorking(false);
    }
  };

  if (!user) {
    return (
      <Page title={mode === 'login' ? 'Tu cuenta' : 'Crear cuenta'} subtitle="Accede a tus pedidos, apartados y beneficios.">
        {syncError ? <Notice tone="error">{syncError}</Notice> : null}
        <Card style={styles.authCard}>
          <View style={styles.switchRow}>
            <Pressable onPress={() => { setMode('login'); setError(''); }} style={[styles.switch, mode === 'login' && styles.switchActive]}>
              <Text style={[styles.switchText, mode === 'login' && styles.switchTextActive]}>Iniciar sesión</Text>
            </Pressable>
            <Pressable onPress={() => { setMode('register'); setError(''); }} style={[styles.switch, mode === 'register' && styles.switchActive]}>
              <Text style={[styles.switchText, mode === 'register' && styles.switchTextActive]}>Crear cuenta</Text>
            </Pressable>
          </View>
          {mode === 'register' ? <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Tu nombre" autoCapitalize="words" /> : null}
          <TextField label="Correo electrónico" value={email} onChangeText={setEmail} placeholder="tu@correo.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <TextField label="Contraseña" value={password} onChangeText={setPassword} placeholder="Al menos 6 caracteres" secureTextEntry autoCapitalize="none" returnKeyType="done" onSubmitEditing={() => { void submit(); }} />
          {mode === 'register' ? (
            <View style={styles.roleSelect}>
              <Text style={styles.label}>Tipo de cuenta</Text>
              <View style={styles.roleChips}>
                <Chip label="Cliente" selected={role === 'customer'} onPress={() => setRole('customer')} />
                <Chip label="Proveedor" selected={role === 'vendor'} onPress={() => setRole('vendor')} />
              </View>
            </View>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          {message ? <Notice tone="success">{message}</Notice> : null}
          <Button label={mode === 'login' ? 'Entrar' : 'Crear mi cuenta'} loading={working} onPress={() => { void submit(); }} />
          <Text style={styles.footnote}>Al ingresar aceptas nuestros términos y condiciones.</Text>
          <Button label="Leer términos" kind="ghost" onPress={() => router.push('/terms')} />
        </Card>
        <Card style={styles.infoCard}>
          <Text style={styles.cardTitle}>¿Ya tienes una cuenta demo?</Text>
          <Text style={styles.muted}>Administrador: admin@mazapin.com · admin123{"\n"}Cliente: cliente@mazapin.com · cliente123</Text>
        </Card>
        <Text style={styles.apiLabel}>API: {API_BASE_URL}</Text>
      </Page>
    );
  }

  return (
    <Page title="Mi cuenta" subtitle="Tu espacio en Mazapin.">
      {syncError ? <Notice tone="error">{syncError}</Notice> : null}
      <Card style={styles.profile}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{user.name.trim().charAt(0).toLocaleUpperCase()}</Text></View>
        <View style={styles.profileCopy}>
          <Text style={styles.cardTitle}>{user.name}</Text>
          <Text style={styles.muted}>{user.email}</Text>
          <Chip label={roleLabel(user.role)} selected />
        </View>
      </Card>
      <View style={styles.metrics}>
        <Metric label="Pedidos" value={orders.length} />
        <Metric label="Productos en carrito" value={cart.reduce((sum, item) => sum + item.quantity, 0)} />
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {message ? <Notice tone="success">{message}</Notice> : null}

      {user.role === 'admin' ? <Button label="Abrir dashboard" kind="secondary" onPress={() => router.push('/dashboard')} /> : null}
      {user.role === 'admin' ? <Button label="Administrar productos y usuarios" kind="secondary" onPress={() => router.push('/admin')} /> : null}
      {user.role === 'vendor' ? <Button label="Abrir panel de proveedor" kind="secondary" onPress={() => router.push('/vendor')} /> : null}

      <Card>
        <View style={styles.statusHeader}>
          <View style={[styles.statusDot, wearableStatus?.connected && styles.statusConnected]} />
          <View style={styles.profileCopy}>
            <Text style={styles.cardTitle}>Wearable</Text>
            <Text style={styles.muted}>{wearableStatus?.message || 'Consulta o sincroniza tu dispositivo.'}</Text>
          </View>
          <Pressable onPress={() => { void perform(refreshWearableStatus, 'Estado actualizado.'); }}><Text style={styles.refreshText}>Actualizar</Text></Pressable>
        </View>
        {wearableStatus?.connected ? (
          <>
            <Text style={styles.muted}>Conectados: {wearableStatus.connectedWearables} · Batería: {wearableStatus.battery}%</Text>
            {wearableStatus.latestNotification ? <Notice>{wearableStatus.latestNotification.title}: {wearableStatus.latestNotification.message}</Notice> : null}
            <Button label="Desconectar wearable" kind="danger" loading={working} onPress={() => { void perform(unpairWearable, 'Wearable desconectado.'); }} />
          </>
        ) : null}
        <Text style={styles.label}>Tu código de sincronización</Text>
        <Text style={styles.pairingCode}>{user.wearablePairingCode || 'Aún no se generó'}</Text>
        <Text style={styles.muted}>Ingresa este código en la aplicación del wearable para vincularlo a tu cuenta.</Text>
        <Button label="Generar código nuevo" kind="secondary" loading={working} onPress={() => { void perform(regenerateWearableCode, 'Código actualizado.'); }} />
        <TextField label="Código de un usuario para vincular este dispositivo" value={pairingCode} onChangeText={setPairingCode} placeholder={user.wearablePairingCode || 'Código de sincronización'} autoCapitalize="characters" />
        <Button label="Vincular dispositivo" kind="secondary" loading={working} onPress={() => { void perform(() => pairWearable(pairingCode || user.wearablePairingCode || ''), 'Dispositivo sincronizado.'); }} />
        {wearableStatus?.connected ? <Button label="Enviar acción de prueba" kind="ghost" loading={working} onPress={() => { void perform(() => sendWearableAction('refresh'), 'Acción enviada.'); }} /> : null}
      </Card>
      <Button label="Cerrar sesión" kind="danger" loading={working} onPress={() => { void perform(logout, 'Sesión cerrada.'); }} />
      <Text style={styles.apiLabel}>API: {API_BASE_URL}</Text>
    </Page>
  );
}

function roleLabel(role: string) {
  if (role === 'admin') return 'Administrador';
  if (role === 'vendor') return 'Proveedor';
  return 'Cliente';
}

const styles = StyleSheet.create({
  authCard: { gap: 16 },
  switchRow: { flexDirection: 'row', backgroundColor: palette.background, borderRadius: 12, padding: 4 },
  switch: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 10 },
  switchActive: { backgroundColor: palette.accent },
  switchText: { color: palette.muted, fontSize: 13, fontWeight: '700' },
  switchTextActive: { color: palette.background },
  roleSelect: { gap: 9 },
  roleChips: { flexDirection: 'row', gap: 8 },
  label: { color: palette.muted, fontSize: 13, fontWeight: '700' },
  footnote: { color: palette.muted, textAlign: 'center', fontSize: 12 },
  infoCard: { gap: 7 },
  cardTitle: { color: palette.text, fontSize: 17, fontWeight: '800' },
  muted: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  apiLabel: { color: palette.muted, fontSize: 10, textAlign: 'center' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: palette.accent, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: palette.background, fontSize: 27, fontWeight: '900' },
  profileCopy: { flex: 1, gap: 5 },
  metrics: { flexDirection: 'row', gap: 10 },
  statusHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.muted },
  statusConnected: { backgroundColor: palette.success },
  refreshText: { color: palette.accent, fontWeight: '800' },
  pairingCode: { color: palette.accent, fontSize: 27, fontWeight: '900', letterSpacing: 5 },
});
