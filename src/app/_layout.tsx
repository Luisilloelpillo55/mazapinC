import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppProvider } from '@/state/AppProvider';
import { SupportChat } from '@/components/support-chat';

const appTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#071321',
    card: '#102133',
    border: '#284056',
    text: '#f5f7fa',
    primary: '#f1c75b',
  },
};

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemeProvider value={appTheme}>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#071321' } }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="dashboard" options={{ headerShown: true, title: 'Dashboard', headerStyle: { backgroundColor: '#102133' }, headerTintColor: '#f5f7fa' }} />
            <Stack.Screen name="vendor" options={{ headerShown: true, title: 'Proveedor', headerStyle: { backgroundColor: '#102133' }, headerTintColor: '#f5f7fa' }} />
            <Stack.Screen name="admin" options={{ headerShown: true, title: 'Administración', headerStyle: { backgroundColor: '#102133' }, headerTintColor: '#f5f7fa' }} />
            <Stack.Screen name="terms" options={{ headerShown: true, title: 'Términos', headerStyle: { backgroundColor: '#102133' }, headerTintColor: '#f5f7fa' }} />
            <Stack.Screen name="contact" options={{ headerShown: true, title: 'Contacto', headerStyle: { backgroundColor: '#102133' }, headerTintColor: '#f5f7fa' }} />
          </Stack>
          <SupportChat />
        </ThemeProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
