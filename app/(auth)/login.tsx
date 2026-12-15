import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../services/store';
import { isSupabaseConfigured } from '../../services/supabase';
import { C, S, Button, cardShadow } from '../../components/common/ui';

export default function Login() {
  const insets = useSafeAreaInsets();
  const { session, signIn } = useData();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (session) return <Redirect href="/(tabs)/dashboard" />;

  const submit = async () => {
    if (!isSupabaseConfigured) {
      Alert.alert(
        'Supabase setup required',
        'Add your Supabase project URL and anon key to the .env file, then restart Expo.'
      );
      return;
    }

    setBusy(true);
    try {
      await signIn(email, password);
    } catch (e) {
      Alert.alert(
        'Sign in failed',
        e instanceof Error ? e.message : 'Check your credentials.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={[
        S.content,
        { paddingTop: insets.top + 18, flexGrow: 1, justifyContent: 'center' },
      ]}
    >
      <View className="mb-[35px] items-center">
        <Image
          source={require('../../assets/images/logo.png')}
          resizeMode="cover"
          className="mb-4 h-[112px] w-[112px] rounded-[26px]"
        />
        <Text className="text-[28px] font-extrabold tracking-[-0.5px] text-navy">
          The Army Fitness
        </Text>
        <Text className="mt-[3px] text-[13px] text-muted">GYM MANAGEMENT</Text>
      </View>

      <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Text className="mb-[5px] text-[20px] font-extrabold text-navy">Welcome back</Text>
        <Text className="mb-[22px] mt-[3px] text-[13px] text-muted">
          Sign in to sync your gym across devices.
        </Text>

        <Text className="mb-[7px] text-[12px] font-bold text-muted">EMAIL</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Email address"
          className="mb-[14px] rounded-[12px] border border-line bg-white px-[14px] py-[13px] text-[15px] text-ink"
        />

        <Text className="mb-[7px] text-[12px] font-bold text-muted">PASSWORD</Text>
        <View className="relative">
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            placeholder="Your password"
            className="mb-[14px] rounded-[12px] border border-line bg-white py-[13px] pl-[14px] pr-[54px] text-[15px] text-ink"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword((v) => !v)}
            hitSlop={10}
            className="absolute right-[15px] top-[13px] p-1"
          >
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={21}
              color={C.muted}
            />
          </Pressable>
        </View>

        {busy ? <ActivityIndicator color={C.blue} /> : <Button title="SIGN IN" onPress={submit} />}
      </View>

      <Text className="mt-[22px] text-center text-[11px] text-muted">
        Sign in with your gym account.
      </Text>
    </ScrollView>
  );
}
