import React, { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as FileSystem from 'expo-file-system/legacy';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { requireOptionalNativeModule } from 'expo';
import { Ionicons } from '@expo/vector-icons';
import { C, S } from '../common/ui';
import { Member, money } from '../../types';
import { useData } from '../../services/store';

type MessageType = 'welcome' | 'upgrade' | 'renewal';
const WhatsAppComposer = Platform.OS === 'android'
  ? requireOptionalNativeModule<{ open: (uri: string, message: string, phone: string) => Promise<boolean> }>('WhatsAppComposer')
  : null;

const dateLabel = (value: string) => {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

function makeMessage(member: Member, kind: MessageType, templates: { welcome?: string; upgrade?: string; renewal?: string }) {
  const template = kind === 'welcome' ? templates.welcome : kind === 'upgrade' ? templates.upgrade : templates.renewal;
  const values: Record<string, string> = {
    name: member.name,
    plan: member.plan,
    start_date: dateLabel(member.start),
    expiry_date: dateLabel(member.end),
    balance: money(Math.max(0, member.fee - member.discount - member.paid)),
    member_id: member.memberCode || member.id.slice(0, 10),
  };
  const fallback = kind === 'welcome'
    ? 'Hi {name}! 🙌 Your gym pass is here! 🎉 You can use it to access The Army Fitness 🪖 from {start_date} to {expiry_date}.'
    : kind === 'upgrade'
      ? 'Hi {name}! 🎉💪\n\nGreat news! Your gym membership has been successfully upgraded! 🚀\n\nYour new membership plan is now active from {start_date} to {expiry_date}.\n\nKeep challenging yourself, stay consistent, and take your fitness journey to the next level! 🔥\n\nThank you for being part of The Army Fitness! 🪖\n\nTeam The Army Fitness 🏋️'
      : 'Hello {name}, your membership will expire on {expiry_date}. Your balance is {balance}.';
  return (template || fallback).replace(/\{([a-z_]+)\}/gi, (placeholder, key: string) => values[key.toLowerCase()] ?? placeholder);
}

export default function MembershipCardActions({ member, cardRef }: { member: Member; cardRef: React.RefObject<React.ElementRef<typeof View> | null> }) {
  const { settings } = useData();
  const [sharingType, setSharingType] = useState<MessageType | null>(null);

  const share = async (kind: MessageType) => {
    if (sharingType) return;
    setSharingType(kind);
    try {
      if (!cardRef.current) throw new Error('The card preview is not ready yet. Try again in a moment.');
      const capturedUri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      const safeId = (member.memberCode || member.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      if (!FileSystem.cacheDirectory) throw new Error('Could not access temporary storage for the card image.');
      const cardUri = `${FileSystem.cacheDirectory}membership-card-${safeId}-${Date.now()}.png`;
      await FileSystem.copyAsync({ from: capturedUri, to: cardUri });
      const message = makeMessage(member, kind, {
        welcome: settings?.welcome_template,
        upgrade: settings?.upgrade_template,
        renewal: settings?.whatsapp_template,
      });

      if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
        Alert.alert('Use the mobile app', 'Sharing the membership card with its message is available on Android and iPhone.');
        return;
      }
      if (Platform.OS === 'android') {
        if (!WhatsAppComposer) throw new Error('Install a new app build to use direct WhatsApp sharing.');
        await WhatsAppComposer.open(cardUri, message, member.phone);
        return;
      }
      if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is not available on this device.');
      await Clipboard.setStringAsync(message);
      await Sharing.shareAsync(cardUri, { mimeType: 'image/png', dialogTitle: 'Share membership card' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not prepare the card for sharing.';
      Alert.alert('Could not share membership card', message.includes('ActivityNotFoundException') || message.includes('No Activity found')
        ? 'No app on this phone can share the image. Install WhatsApp or WhatsApp Business and try again.'
        : message);
    } finally {
      setSharingType(null);
    }
  };

  const buttons: { type: MessageType; label: string }[] = [
    { type: 'welcome', label: 'Share Welcome message' },
    { type: 'upgrade', label: 'Share upgraded membership message' },
    { type: 'renewal', label: 'Share renewal expiry message' },
  ];

  return <View style={[S.card, { marginBottom: 13 }]}>
    <Text style={S.section}>WhatsApp membership card</Text>
    <Text style={{ color: C.muted, fontSize: 12, lineHeight: 18, marginBottom: 10 }}>
      Open WhatsApp with the card and matching message ready to review. Choose the member’s chat if prompted, then tap Send.
    </Text>
    {buttons.map(({ type, label }) => <Pressable key={type} disabled={!!sharingType} onPress={() => share(type)} style={{ minHeight: 48, borderRadius: 12, backgroundColor: '#16A765', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 10, marginBottom: 8, opacity: sharingType && sharingType !== type ? 0.62 : 1 }}>
      <Ionicons name={sharingType === type ? 'time-outline' : 'logo-whatsapp'} size={18} color="white" />
      <Text style={{ color: 'white', fontWeight: '800', fontSize: 13 }}>{sharingType === type ? 'PREPARING…' : label}</Text>
    </Pressable>)}
    <Text style={{ fontSize: 10, color: C.muted, lineHeight: 15, marginTop: 2 }}>On iPhone, use the share sheet and paste the copied message if needed. Nothing is sent until you tap Send.</Text>
  </View>;
}
