import React from 'react';
import { Tabs, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../../components/common/ui';
import { useData } from '../../services/store';

const tabIcons = {
  dashboard: { outline: 'grid-outline', filled: 'grid' },
  members: { outline: 'people-outline', filled: 'people' },
  add: { outline: 'add-circle-outline', filled: 'add-circle' },
  settings: { outline: 'settings-outline', filled: 'settings' },
} as const;

export default function TabLayout() {
  const { session, loading } = useData();
  const insets = useSafeAreaInsets();

  if (loading) return null;
  if (!session) return <Redirect href="/(auth)/login" />;

  return (
    <Tabs
      screenOptions={({ route }) => {
        const icons = tabIcons[route.name as keyof typeof tabIcons];
        return {
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: C.blue,
          tabBarInactiveTintColor: '#84939D',
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginTop: 1, marginBottom: 1 },
          tabBarItemStyle: { paddingTop: 3 },
          tabBarStyle: {
            height: 60 + insets.bottom,
            paddingTop: 5,
            paddingBottom: Math.max(insets.bottom, 5),
            borderTopColor: C.line,
            borderTopWidth: 1,
            backgroundColor: '#FFFFFF',
            elevation: 12,
          },
          tabBarIcon: ({ color, focused }) => (
            <View
              style={{
                width: 38,
                height: 27,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused ? C.pale : 'transparent',
              }}
            >
              <Ionicons
                name={(focused ? icons?.filled : icons?.outline) as any}
                size={22}
                color={String(color)}
              />
            </View>
          ),
        };
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="members" options={{ title: 'Members' }} />
      <Tabs.Screen name="add" options={{ title: 'Add member' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}
