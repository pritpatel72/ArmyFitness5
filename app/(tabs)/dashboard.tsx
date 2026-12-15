import React, { useState } from 'react';
import { ScrollView, View, Text, Pressable, Modal, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header, S, C, cardShadow } from '../../components/common/ui';
import { useData } from '../../services/store';
import { daysLeft, money, statusOf } from '../../types';
import { openWhatsAppMessage } from '../../services/whatsapp';

const ranges = ['Today', '7 Days', '1 Month', '3 Months', '6 Months', 'All Time'];

export default function Dashboard() {
  const { members, payments, settings } = useData();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState('Today');
  const [open, setOpen] = useState(false);

  const threshold = settings?.expiry_threshold_days ?? 7;
  const active = members.filter((m) => statusOf(m, threshold) === 'Active').length;
  const expired = members.filter((m) => statusOf(m, threshold) === 'Expired').length;
  const soon = members.filter((m) => statusOf(m, threshold) === 'Expiring').length;
  const pending = members.reduce((a, m) => a + Math.max(0, m.fee - m.discount - m.paid), 0);

  const income = payments
    .filter(
      (p) =>
        new Date(p.paid_at).getMonth() === new Date().getMonth() &&
        new Date(p.paid_at).getFullYear() === new Date().getFullYear()
    )
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const monthly = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 5 + i);
    const total = payments
      .filter(
        (p) =>
          new Date(p.paid_at).getMonth() === d.getMonth() &&
          new Date(p.paid_at).getFullYear() === d.getFullYear()
      )
      .reduce((sum, p) => sum + Number(p.amount), 0);
    return { label: d.toLocaleDateString('en-IN', { month: 'short' }), total };
  });

  const maxIncome = Math.max(1, ...monthly.map((m) => m.total));

  const sendReminder = (m: (typeof members)[number]) => {
    const due = Math.max(0, m.fee - m.discount - m.paid);
    const message = (
      settings?.whatsapp_template ||
      'Hello {name}, your membership will expire on {expiry_date}. Your balance is {balance}.'
    )
      .replaceAll('{name}', m.name)
      .replaceAll('{expiry_date}', new Date(m.end).toLocaleDateString('en-IN'))
      .replaceAll('{balance}', money(due));

    openWhatsAppMessage(m.phone, message).catch((error) =>
      Alert.alert(
        'Could not open WhatsApp',
        error instanceof Error
          ? error.message
          : 'Check the member WhatsApp number and try again.'
      )
    );
  };

  const metrics = [
    ['Total Members', members.length.toLocaleString(), 'people', '#0095C8'],
    ['Monthly Income', money(income), 'trending-up', '#10B981'],
    ['Active Members', active.toLocaleString(), 'fitness', '#10B981'],
    ['Pending', money(pending), 'alert-circle', '#F59E0B'],
    ['Expired', String(expired), 'close-circle', '#EF4444'],
    ['Expiring Soon', String(soon), 'time', '#F59E0B'],
  ] as const;

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={[S.content, { paddingTop: insets.top + 18 }]}
    >
      <Header
        title="Welcome, Sir"
        subtitle="THE ARMY FITNESS"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => router.push('/(tabs)/notifications')}
            className="rounded-[12px] border border-line bg-white p-[11px]"
          >
            <Ionicons name="notifications-outline" size={20} color={C.navy} />
          </Pressable>
        }
      />

      <View className="mb-4 flex-row gap-[10px]">
        <Pressable
          onPress={() => setOpen(true)}
          className="flex-row items-center gap-[7px] rounded-[11px] bg-mist px-[13px] py-[10px]"
        >
          <Ionicons name="calendar-outline" size={16} color={C.blue} />
          <Text className="font-bold text-navy">{range}</Text>
          <Ionicons name="chevron-down" size={14} color={C.blue} />
        </Pressable>
      </View>

      <View className="mb-[17px] flex-row flex-wrap gap-[10px]">
        {metrics.map(([label, value, icon, color]) => (
          <View
            key={label}
            className="min-h-[103px] w-[48%] rounded-[18px] border border-[#EAF0F3] bg-white p-[13px]"
            style={cardShadow}
          >
            <View className="flex-row items-center justify-between">
              <Text className="flex-1 text-[11px] font-bold text-muted">{label}</Text>
              <Ionicons name={icon as any} size={17} color={color} />
            </View>
            <Text className="mt-[11px] text-[22px] font-extrabold text-navy">{value}</Text>
          </View>
        ))}
      </View>

      <View className="mb-[18px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <View className="mb-[5px] flex-row justify-between">
          <View>
            <Text className="mb-3 text-[16px] font-extrabold text-navy">Monthly income</Text>
            <Text className="mt-[3px] text-[13px] text-muted">Last 6 months · ₹ lakhs</Text>
          </View>
          <Ionicons name="ellipsis-horizontal" size={20} color={C.muted} />
        </View>
        <View className="h-[145px] flex-row items-end justify-around pt-3">
          {monthly.map((m, i) => (
            <View key={i} className="flex-1 items-center">
              <Text className="mb-[5px] text-[9px] text-muted">
                {(m.total / 100000).toFixed(1)}
              </Text>
              <View
                className={`w-[25px] rounded-[6px] ${
                  i === 5 ? 'bg-navy opacity-100' : 'bg-bondi opacity-80'
                }`}
                style={{ height: Math.max(5, (m.total / maxIncome) * 100) }}
              />
              <Text className="mt-[7px] text-[10px] text-muted">{m.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View className="mb-[11px] flex-row items-center justify-between">
        <Text className="text-[16px] font-extrabold text-navy">Renewal follow-ups</Text>
        <Pressable onPress={() => router.push('/(tabs)/members')}>
          <Text className="text-[12px] font-extrabold text-bondi">View all</Text>
        </Pressable>
      </View>

      {members
        .filter((m) => daysLeft(m.end) < 10 || m.fee - m.discount - m.paid > 0)
        .slice(0, 4)
        .map((m) => (
          <Pressable
            key={m.id}
            onPress={() => router.push(`/members/${m.id}`)}
            className="mb-[9px] flex-row items-center rounded-[18px] border border-[#EAF0F3] bg-white p-[13px]"
            style={cardShadow}
          >
            <View className="mr-[11px] h-[42px] w-[42px] items-center justify-center rounded-full bg-mist">
              <Text className="font-extrabold text-bondi">
                {m.name
                  .split(' ')
                  .map((x) => x[0])
                  .join('')}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="font-extrabold text-navy">{m.name}</Text>
              <Text className="mt-[3px] text-[12px] text-muted">
                {daysLeft(m.end) < 0
                  ? `Expired ${Math.abs(daysLeft(m.end))} days ago`
                  : daysLeft(m.end) <= 7
                    ? `Expires in ${daysLeft(m.end)} days`
                    : `Balance due ${money(m.fee - m.discount - m.paid)}`}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`WhatsApp ${m.name}`}
              onPress={(event) => {
                event.stopPropagation();
                sendReminder(m);
              }}
              className="h-[42px] w-[42px] items-center justify-center rounded-[12px] bg-[#E8F8F0]"
            >
              <Ionicons name="logo-whatsapp" color="#20A66A" size={20} />
            </Pressable>
          </Pressable>
        ))}

      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          className="flex-1 justify-center bg-[#102A4355] p-8"
        >
          <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-2" style={cardShadow}>
            {ranges.map((r) => (
              <Pressable
                key={r}
                onPress={() => {
                  setRange(r);
                  setOpen(false);
                }}
                className="border-b border-line p-[14px]"
              >
                <Text className={r === range ? 'font-extrabold text-bondi' : 'font-medium text-ink'}>
                  {r}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}
