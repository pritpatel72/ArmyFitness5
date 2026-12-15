import { Redirect } from 'expo-router';
import { useData } from '../services/store';

export default function Index() {
  const { session, loading } = useData();
  if (loading) return null;
  return <Redirect href={session ? '/(tabs)/dashboard' : '/(auth)/login'} />;
}
