import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const icons: Record<string, string> = {
  index: '⌂',
  catalog: '▦',
  cart: '▤',
  account: '●',
  more: '•••',
};

export default function TabLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#f1c75b',
        tabBarInactiveTintColor: '#adbac8',
        tabBarStyle: {
          backgroundColor: '#102133',
          borderTopColor: '#284056',
          borderTopWidth: 1,
          height: 62 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 5,
          elevation: 12,
        },
        tabBarIcon: ({ focused, color }) => (
          <Text style={{ color, fontSize: focused ? 24 : 22, fontWeight: '800' }}>{icons[route.name]}</Text>
        ),
      })}>
      <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="catalog" options={{ title: 'Catálogo' }} />
      <Tabs.Screen name="cart" options={{ title: 'Carrito' }} />
      <Tabs.Screen name="account" options={{ title: 'Cuenta' }} />
      <Tabs.Screen name="more" options={{ title: 'Más' }} />
    </Tabs>
  );
}
