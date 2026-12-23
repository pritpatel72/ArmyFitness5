import React, { useEffect, useRef, useState } from 'react';
import { Alert, ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../services/store';
import { isSupabaseConfigured } from '../../services/supabase';
import { C, S, Button } from '../../components/common/ui';

export default function Login() {
  const insets = useSafeAreaInsets();
  const { session, signIn } = useData();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const passwordRef = useRef<React.ElementRef<typeof TextInput>>(null);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (session) return <Redirect href="/(tabs)/dashboard" />;
  const submit = async () => {
    if (busy) return;
    if (!isSupabaseConfigured) {
      Alert.alert('Supabase setup required', 'Add your Supabase project URL and anon key to the .env file, then restart Expo.');
      return;
    }
    setBusy(true);
    try { await signIn(email, password); }
    catch (e) { Alert.alert('Sign in failed', e instanceof Error ? e.message : 'Check your credentials.'); }
    finally { setBusy(false); }
  };

  return <KeyboardAvoidingView style={S.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets={false}
      contentContainerStyle={[S.content, { flexGrow: 1, justifyContent: keyboardOpen ? 'flex-start' : 'center', paddingTop: insets.top + (keyboardOpen ? 8 : 18), paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={{ alignItems: 'center', marginBottom: keyboardOpen ? 14 : 35 }}>
        <Image source={require('../../assets/images/logo.png')} resizeMode="cover" style={{ width: keyboardOpen ? 48 : 112, height: keyboardOpen ? 48 : 112, borderRadius: keyboardOpen ? 12 : 26, marginBottom: keyboardOpen ? 5 : 16 }} />
        <Text style={[S.title, { fontSize: keyboardOpen ? 20 : 28 }]}>The Army Fitness</Text>
        {!keyboardOpen && <Text style={S.subtitle}>GYM MANAGEMENT</Text>}
      </View>
      <View style={S.card}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: C.navy, marginBottom: 5 }}>Welcome back</Text>
        <Text style={[S.subtitle, { marginBottom: 22 }]}>Sign in to sync your gym across devices.</Text>
        <Text style={S.label}>EMAIL</Text>
        <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} placeholder="Email address" style={S.input} />
        <Text style={S.label}>PASSWORD</Text>
        <View style={{ position: 'relative' }}>
          <TextInput ref={passwordRef} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} returnKeyType="go" onSubmitEditing={submit} placeholder="Your password" style={[S.input, { paddingRight: 54 }]} />
          <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword(v => !v)} hitSlop={10} style={{ position: 'absolute', right: 15, top: 13, padding: 4 }}>
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={21} color={C.muted} />
          </Pressable>
        </View>
        {busy ? <ActivityIndicator color={C.blue} /> : <Button title="SIGN IN" onPress={submit} />}
      </View>
      {!keyboardOpen && <Text style={{ textAlign: 'center', color: C.muted, fontSize: 11, marginTop: 22 }}>Sign in with your gym account.</Text>}
    </ScrollView>
  </KeyboardAvoidingView>;
}
