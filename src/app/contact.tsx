import { useState } from 'react';
import { Share, StyleSheet, Text } from 'react-native';

import { Button, Card, Notice, Page, TextField, palette } from '@/components/mobile-ui';
import { useApp } from '@/state/AppProvider';

export default function ContactScreen() {
  const { user } = useApp();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const send = async () => {
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !message.trim()) {
      setError('Completa tu nombre, un correo válido y el mensaje.');
      setFeedback('');
      return;
    }
    try {
      await Share.share({
        title: 'Consulta para el equipo de Mazapin',
        message: `Para: soporte@mazapin.local\nDe: ${name.trim()} <${email.trim()}>\n\n${message.trim()}`,
      });
      setError('');
      setFeedback('Se abrió el menú para compartir tu mensaje. El backend de Mazapin todavía no ofrece un servicio de envío de consultas.');
    } catch (shareError) {
      setError(shareError instanceof Error ? shareError.message : 'No se pudo abrir el menú para compartir.');
      setFeedback('');
    }
  };

  return (
    <Page title="Hablemos con Mazapin" subtitle="¿Dudas sobre pedidos, reservas, soporte o wearables?">
      <Card style={styles.contactCard}>
        <Text style={styles.details}>✉  soporte@mazapin.local</Text>
        <Text style={styles.details}>☎  +52 000 000 0000</Text>
        <Text style={styles.details}>⌖  Ciudad de México, MX</Text>
      </Card>
      <Card style={styles.form}>
        <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Tu nombre" autoCapitalize="words" />
        <TextField label="Correo electrónico" value={email} onChangeText={setEmail} placeholder="tuemail@ejemplo.com" keyboardType="email-address" autoCapitalize="none" />
        <TextField label="Mensaje" value={message} onChangeText={setMessage} placeholder="Escribe tu consulta o solicitud…" multiline />
        {error ? <Notice tone="error">{error}</Notice> : null}
        {feedback ? <Notice tone="success">{feedback}</Notice> : null}
        <Button label="Compartir mensaje" onPress={() => { void send(); }} />
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  contactCard: { gap: 10, backgroundColor: '#142940' },
  details: { color: palette.text, fontSize: 14, fontWeight: '600' },
  form: { gap: 14 },
});
