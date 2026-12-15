import React from 'react';
import { Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { StoreProvider, useStore } from '../lib/store';
import { Button, LoadingScreen, colors } from '../components/ui';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  return (
    <View
      style={{
        width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
        backgroundColor: focused ? colors.primary : colors.soft,
      }}
    >
      <Text style={{ color: focused ? '#fff' : colors.primaryDark, fontWeight: '800', fontSize: 15 }}>
        {label}
      </Text>
    </View>
  );
}

function Navigator() {
  const store = useStore();
  if (store.loading) return <LoadingScreen />;
  if (store.error) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: 'center', gap: 16, backgroundColor: colors.bg }}>
        <Text style={{ fontSize: 26, fontWeight: '800', color: colors.ink }}>Dati non aperti</Text>
        <Text style={{ fontSize: 17, lineHeight: 24, color: colors.muted }}>{store.error}</Text>
        <Button label="Riprova" onPress={() => void store.refresh()} />
      </View>
    );
  }
  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabelStyle: { fontSize: 13, fontWeight: '700' },
          tabBarStyle: { height: 72, paddingTop: 8, paddingBottom: 10, backgroundColor: '#fff' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Oggi', tabBarIcon: ({ focused }) => <TabIcon label="O" focused={focused} /> }} />
        <Tabs.Screen name="diario" options={{ title: 'Diario', tabBarIcon: ({ focused }) => <TabIcon label="D" focused={focused} /> }} />
        <Tabs.Screen name="agenda" options={{ title: 'Agenda', tabBarIcon: ({ focused }) => <TabIcon label="A" focused={focused} /> }} />
        <Tabs.Screen name="salute" options={{ title: 'Salute', tabBarIcon: ({ focused }) => <TabIcon label="S" focused={focused} /> }} />
        <Tabs.Screen name="cose-da-fare" options={{ title: 'Cose da fare', tabBarIcon: ({ focused }) => <TabIcon label="✓" focused={focused} /> }} />
        <Tabs.Screen name="impostazioni" options={{ title: 'Famiglia', href: null }} />
      </Tabs>
    </>
  );
}

export default function RootLayout() {
  return (
    <StoreProvider>
      <Navigator />
    </StoreProvider>
  );
}
