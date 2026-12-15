import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://setup-required.supabase.co';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'setup-required';

export const isSupabaseConfigured =
  url.startsWith('https://') &&
  !url.includes('YOUR_PROJECT_ID') &&
  !url.includes('setup-required') &&
  anonKey !== 'YOUR_SUPABASE_ANON_KEY' &&
  anonKey !== 'setup-required';

export const supabase = createClient(url, anonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
