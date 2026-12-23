import '../global.css';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DataProvider, useData } from '../services/store';
import StartupLoading from '../components/common/StartupLoading';

const client = new QueryClient();

function AppNavigation() {
  const { loading } = useData();
  const [started, setStarted] = useState(false);
  return <View style={{ flex: 1 }}>
    <StatusBar style={started ? 'dark' : 'light'} />
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="members/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="members/edit/[id]" />
    </Stack>
    {!started && <StartupLoading ready={!loading} onFinish={() => setStarted(true)} />}
  </View>;
}

export default function RootLayout() {
  return <SafeAreaProvider><QueryClientProvider client={client}><DataProvider>
    <AppNavigation />
  </DataProvider></QueryClientProvider></SafeAreaProvider>;
}
