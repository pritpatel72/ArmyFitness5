import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, Linking, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { C, cardShadow } from '../../components/common/ui';
import MemberAvatar from '../../components/members/MemberAvatar';
import { useData } from '../../services/store';
import { daysLeft, money, statusOf, Member } from '../../types';

const KEY = 'taf-dismissed-notifications-v1';

type Kind = 'Expired' | 'Expiring';
type Notice = { member: Member; kind: Kind; key: string; days: number; due: number };

export default function Notifications() {
  const insets = useSafeAreaInsets();
  const { members, settings } = useData();
  const router = useRouter();
  const [filter, setFilter] = useState<'All' | Kind>('All');
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v) setDismissed(JSON.parse(v));
      })
      .catch(() => Alert.alert('Notifications', 'Could not load dismissed notifications.'))
      .finally(() => setReady(true));
  }, []);

  const notices = useMemo<Notice[]>(
    () =>
      members.flatMap((member) => {
        const status = statusOf(member, settings?.expiry_threshold_days ?? 7);
        if (status === 'Active') return [];
        return [
          {
            member,
            kind: status as Kind,
            key: `${member.id}:${status}`,
            days: daysLeft(member.end),
            due: Math.max(0, member.fee - member.discount - member.paid),
          },
        ];
      }),
    [members, settings]
  );

  const remaining = notices.filter((n) => !dismissed.includes(n.key));
  const expired = remaining.filter((n) => n.kind === 'Expired');
  const expiring = remaining.filter((n) => n.kind === 'Expiring');
  const visible = remaining.filter((n) => filter === 'All' || n.kind === filter);

  const save = useCallback(async (next: string[]) => {
    setDismissed(next);
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      Alert.alert('Notifications', 'Could not save notification changes.');
    }
  }, []);

  const clearAll = () => {
    if (!notices.length) return;
    save([...new Set([...dismissed, ...notices.map((n) => n.key)])]);
  };

  const sendWhatsApp = (n: Notice) => {
    const msg = (
      settings?.whatsapp_template ||
      'Hello {name}, your membership expired on {expiry_date}. Your pending balance is {balance}.'
    )
      .replaceAll('{name}', n.member.name)
      .replaceAll('{expiry_date}', new Date(n.member.end).toLocaleDateString('en-IN'))
      .replaceAll('{balance}', money(n.due));

    Linking.openURL(
      `https://wa.me/${n.member.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`
    ).catch(() => Alert.alert('WhatsApp unavailable', 'Install WhatsApp to send a message.'));
  };

  const chip = (label: string, count: number, kind: 'All' | Kind, color: string, bg: string) => (
    <Pressable
      key={label}
      onPress={() => setFilter(kind)}
      className="rounded-[18px] border px-3 py-2"
      style={{
        backgroundColor: filter === kind ? color : bg,
        borderColor: filter === kind ? color : color + '35',
      }}
    >
      <Text
        className="text-[12px] font-extrabold"
        style={{ color: filter === kind ? 'white' : color }}
      >
        {label} ({count})
      </Text>
    </Pressable>
  );

  return (
    <View className="flex-1 bg-surface">
      <View
        className="flex-row items-center border-b border-line bg-white px-[18px] pb-3"
        style={{ paddingTop: insets.top + 16 }}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/dashboard'))}
          hitSlop={10}
          className="flex-1 flex-row items-center gap-2"
        >
          <Ionicons name="arrow-back" size={20} color={C.navy} />
          <Text className="text-[18px] font-extrabold text-navy">Notifications</Text>
        </Pressable>
        <Pressable onPress={clearAll} disabled={!notices.length} hitSlop={8}>
          <Text className={`text-[13px] font-extrabold ${notices.length ? 'text-bondi' : 'text-muted'}`}>
            Clear All
          </Text>
        </Pressable>
      </View>

      <View className="flex-row gap-[7px] border-b border-line bg-white px-[14px] py-3">
        {chip('All', notices.length, 'All', C.blue, '#EAF7FC')}
        {chip('Expired', expired.length, 'Expired', C.red, '#FEF2F2')}
        {chip('Expiring Soon', expiring.length, 'Expiring', C.orange, '#FFF7E8')}
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 24 }}>
        {!ready ? null : visible.length === 0 ? (
          <View className="mt-[6px] items-center rounded-[18px] border border-[#EAF0F3] bg-white p-7" style={cardShadow}>
            <Ionicons name="checkmark-circle-outline" size={34} color={C.green} />
            <Text className="mt-[9px] text-[15px] font-extrabold text-navy">
              You're all caught up
            </Text>
            <Text className="mt-1 text-[12px] text-muted">No notifications in this filter.</Text>
          </View>
        ) : (
          visible.map((n) => (
            <Pressable
              key={n.key}
              onPress={() => router.push(`/members/${n.member.id}`)}
              className="mb-[10px] rounded-[18px] border border-[#EAF0F3] bg-white p-3"
              style={cardShadow}
            >
              <View className="flex-row items-center">
                <MemberAvatar name={n.member.name} photo={n.member.photo} size={38} />
                <View className="flex-1">
                  <Text numberOfLines={1} className="text-[13px] font-extrabold text-navy">
                    {n.member.name} · ID: {n.member.memberCode || n.member.id.slice(0, 8)}
                  </Text>
                  <Text numberOfLines={1} className="mt-[2px] text-[11px] text-muted">
                    {n.member.phone} · {n.member.plan}
                  </Text>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    save([...dismissed, n.key]);
                  }}
                  hitSlop={8}
                  accessibilityLabel="Dismiss notification"
                  className="ml-[5px] p-[5px]"
                >
                  <Ionicons name="close" size={18} color={C.muted} />
                </Pressable>
              </View>

              <View className="ml-[49px] mt-[5px] flex-row items-center">
                <View
                  className={`rounded-[7px] px-[7px] py-[3px] ${
                    n.kind === 'Expired' ? 'bg-[#FEE2E2]' : 'bg-[#FEF0D5]'
                  }`}
                >
                  <Text
                    className={`text-[9px] font-black ${
                      n.kind === 'Expired' ? 'text-expired' : 'text-[#B86B00]'
                    }`}
                  >
                    {n.kind === 'Expired'
                      ? `EXPIRED · ${Math.abs(n.days)} ${Math.abs(n.days) === 1 ? 'DAY' : 'DAYS'} AGO`
                      : `EXPIRING SOON · ${n.days} ${n.days === 1 ? 'DAY' : 'DAYS'} LEFT`}
                  </Text>
                </View>
              </View>

              <View className="ml-[49px] mt-[5px] flex-row items-center">
                <Text className="flex-1 text-[10px] text-muted">
                  Expiry: {new Date(n.member.end).toLocaleDateString('en-IN')}
                  {n.due > 0 ? ` · Balance: ${money(n.due)}` : ''}
                </Text>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    sendWhatsApp(n);
                  }}
                  accessibilityLabel={`WhatsApp ${n.member.name}`}
                  className="h-7 w-7 items-center justify-center rounded-[8px] bg-[#20B86A]"
                >
                  <Ionicons name="logo-whatsapp" size={16} color="white" />
                </Pressable>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}
