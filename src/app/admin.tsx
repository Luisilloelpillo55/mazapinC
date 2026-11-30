import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, Chip, EmptyState, Notice, Page, SectionTitle, TextField, palette } from '@/components/mobile-ui';
import { useApp } from '@/state/AppProvider';

interface ProductForm {
  title: string;
  description: string;
  category: string;
  price: string;
  vendorPrice: string;
  stock: string;
  badge: string;
  image: string;
}

const emptyForm: ProductForm = { title: '', description: '', category: '', price: '', vendorPrice: '', stock: '', badge: '', image: '' };

export default function AdminScreen() {
  const { user, users, refreshUsers, updateUser, createProduct, error: syncError } = useApp();
  const [form, setForm] = useState(emptyForm);
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  if (user?.role !== 'admin') {
    return <Page title="Administración" subtitle="Acceso exclusivo para administradores."><Notice tone="error">Inicia sesión con una cuenta administradora para administrar la tienda.</Notice></Page>;
  }

  const change = (key: keyof ProductForm) => (value: string) => setForm(current => ({ ...current, [key]: value }));

  const submitProduct = async () => {
    setWorking('product');
    setMessage('');
    setError('');
    const price = Number(form.price);
    const vendorPrice = Number(form.vendorPrice);
    const stock = Number(form.stock);
    if (!form.title.trim() || !form.category.trim() || !form.description.trim() || !form.price || !form.vendorPrice || form.stock === '' ||
        !Number.isFinite(price) || price < 0 || !Number.isFinite(vendorPrice) || vendorPrice < 0 || !Number.isInteger(stock) || stock < 0) {
      setError('Completa los campos obligatorios con precios válidos y una cantidad de inventario entera.');
      setWorking('');
      return;
    }
    try {
      await createProduct({
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        price,
        vendorPrice,
        stock,
        badge: form.badge.trim() || null,
        image: form.image.trim() || null,
      });
      setForm(emptyForm);
      setMessage('Producto creado correctamente.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo crear el producto.');
    } finally {
      setWorking('');
    }
  };

  const toggleStatus = async (id: string, status: 'enabled' | 'disabled') => {
    setWorking(id);
    setError('');
    setMessage('');
    try {
      await updateUser(id, { status });
      setMessage('Estado de cuenta actualizado.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo actualizar el usuario.');
    } finally {
      setWorking('');
    }
  };

  const changeRole = async (id: string, currentRole: string) => {
    const role = currentRole === 'vendor' ? 'customer' : 'vendor';
    setWorking(id);
    setError('');
    try {
      await updateUser(id, { role });
      setMessage(`Rol actualizado a ${role === 'vendor' ? 'proveedor' : 'cliente'}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo actualizar el rol.');
    } finally {
      setWorking('');
    }
  };

  return (
    <Page title="Administración" subtitle="Gestiona el catálogo y las cuentas de la tienda.">
      {syncError ? <Notice tone="error">{syncError}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {message ? <Notice tone="success">{message}</Notice> : null}
      <SectionTitle>Crear nuevo producto</SectionTitle>
      <Card style={styles.form}>
        <TextField label="Título *" value={form.title} onChangeText={change('title')} placeholder="Mazapán de chocolate" />
        <TextField label="Categoría *" value={form.category} onChangeText={change('category')} placeholder="Especiales" />
        <TextField label="Descripción *" value={form.description} onChangeText={change('description')} placeholder="Describe el producto" multiline />
        <View style={styles.formRow}>
          <TextField label="Precio cliente *" value={form.price} onChangeText={change('price')} keyboardType="decimal-pad" placeholder="3.50" containerStyle={styles.formField} />
          <TextField label="Precio proveedor *" value={form.vendorPrice} onChangeText={change('vendorPrice')} keyboardType="decimal-pad" placeholder="1.65" containerStyle={styles.formField} />
        </View>
        <View style={styles.formRow}>
          <TextField label="Inventario *" value={form.stock} onChangeText={change('stock')} keyboardType="number-pad" placeholder="25" containerStyle={styles.formField} />
          <TextField label="Etiqueta" value={form.badge} onChangeText={change('badge')} placeholder="Nuevo" containerStyle={styles.formField} />
        </View>
        <TextField label="URL de imagen" value={form.image} onChangeText={change('image')} keyboardType="url" autoCapitalize="none" placeholder="https://…" />
        <Button label="Crear producto" loading={working === 'product'} onPress={() => { void submitProduct(); }} />
      </Card>

      <View style={styles.usersHeader}>
        <SectionTitle detail={`${users.length} cuentas`}>Usuarios registrados</SectionTitle>
        <Button label="Actualizar" compact kind="secondary" loading={working === 'users'} onPress={() => {
          setWorking('users');
          void refreshUsers().catch(reason => setError(reason instanceof Error ? reason.message : 'No se pudieron cargar usuarios.')).finally(() => setWorking(''));
        }} />
      </View>
      {users.length ? users.map(account => (
        <Card key={account.id} style={styles.userCard}>
          <Text style={styles.userName}>{account.name}</Text>
          <Text style={styles.muted}>{account.email}</Text>
          <View style={styles.tagRow}>
            <Chip label={account.role === 'admin' ? 'Administrador' : account.role === 'vendor' ? 'Proveedor' : 'Cliente'} />
            <Chip label={account.status === 'disabled' ? 'Deshabilitado' : 'Habilitado'} selected={account.status !== 'disabled'} />
          </View>
          {account.role !== 'admin' ? (
            <>
              <Button label={account.status === 'disabled' ? 'Habilitar cuenta' : 'Deshabilitar cuenta'} kind={account.status === 'disabled' ? 'secondary' : 'danger'} compact loading={working === account.id} onPress={() => { void toggleStatus(account.id, account.status === 'disabled' ? 'enabled' : 'disabled'); }} />
              <Button label={account.role === 'vendor' ? 'Cambiar a cliente' : 'Cambiar a proveedor'} kind="ghost" compact loading={working === account.id} onPress={() => { void changeRole(account.id, account.role); }} />
            </>
          ) : <Text style={styles.muted}>Cuenta administrativa protegida.</Text>}
        </Card>
      )) : <EmptyState title="No hay usuarios" detail="Las cuentas registradas aparecerán aquí." />}
    </Page>
  );
}

const styles = StyleSheet.create({
  form: { gap: 13 },
  formRow: { flexDirection: 'row', gap: 10 },
  formField: { flex: 1 },
  usersHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  userCard: { gap: 9 },
  userName: { color: palette.text, fontSize: 16, fontWeight: '800' },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
});
