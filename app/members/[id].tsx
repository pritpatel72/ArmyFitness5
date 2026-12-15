import React, { ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, View, Text, Pressable, Alert, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../services/store';
import { C, S, Button, Header, Field, cardShadow } from '../../components/common/ui';
import MemberPassCard, { buildGymPassMessage } from '../../components/members/MemberPassCard';
import { shareGymPassCard } from '../../services/passCardShare';
import { openWhatsAppMessage } from '../../services/whatsapp';
import { money, statusOf } from '../../types';

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;

const dateLabel = (date: Date) =>
  date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function MemberDetails() {
  const insets = useSafeAreaInsets();
  const { id, sharePass } = useLocalSearchParams<{ id: string; sharePass?: string }>();
  const { members, plans, settings, deleteMember, upgradeMember } = useData();
  const router = useRouter();
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const promptedShare = useRef(false);

  const [sharing, setSharing] = useState(false);
  const [sharingPass, setSharingPass] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState(false);
  const [upgradePlanId, setUpgradePlanId] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('');
  const [upgrading, setUpgrading] = useState(false);

  const m = members.find((x) => x.id === id);
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/members');
  };

  const sharePassCard = async (target = m) => {
    if (!target || sharingPass) return;
    setSharingPass(true);
    try {
      await shareGymPassCard({
        cardRef,
        member: target,
        gymName: settings?.gym_name,
        threshold: settings?.expiry_threshold_days ?? 7,
        whatsappType: settings?.whatsapp_type,
      });
    } catch (e) {
      Alert.alert(
        'Could not share gym pass',
        e instanceof Error ? e.message : 'Please try sharing the gym pass card again.'
      );
    } finally {
      setSharingPass(false);
    }
  };

  useEffect(() => {
    if (sharePass === '1' && m && !promptedShare.current) {
      promptedShare.current = true;
      const timer = setTimeout(() => {
        Alert.alert('Gym pass ready', `Share ${m.name}'s membership pass card on WhatsApp?`, [
          { text: 'Later', style: 'cancel' },
          { text: 'Share pass card', onPress: () => sharePassCard(m) },
        ]);
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [sharePass, m]);

  if (!m) {
    return (
      <View className="flex-1 bg-surface" style={[S.content, { paddingTop: insets.top + 18 }]}>
        <Header title="Member not found" />
        <Button title="BACK TO MEMBERS" onPress={goBack} />
      </View>
    );
  }

  const due = Math.max(0, m.fee - m.discount - m.paid);
  const st = statusOf(m, settings?.expiry_threshold_days ?? 7);
  const upgradePlan = plans.find((plan) => plan.id === upgradePlanId);
  const passMessage = buildGymPassMessage(m, settings?.gym_name);

  const msg = (
    settings?.whatsapp_template ||
    'Hello {name}, your membership will expire on {expiry_date}. Your pending balance is {balance}.'
  )
    .replaceAll('{name}', m.name)
    .replaceAll('{expiry_date}', new Date(m.end).toLocaleDateString('en-IN'))
    .replaceAll('{balance}', money(due));

  const send = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await openWhatsAppMessage(m.phone, msg);
    } catch (e) {
      Alert.alert(
        'Could not open WhatsApp',
        e instanceof Error
          ? e.message
          : 'Check that WhatsApp is installed and the member has an active WhatsApp number.'
      );
    } finally {
      setSharing(false);
    }
  };

  const beginUpgrade = () => {
    const currentPlan = plans.find((plan) => plan.id === m.planId);
    const initial =
      (currentPlan
        ? plans
            .filter((plan) => plan.duration > currentPlan.duration)
            .sort((a, b) => a.duration - b.duration)[0]
        : undefined) ||
      currentPlan ||
      plans[0];

    setUpgradePlanId(initial?.id || '');
    setDiscountAmount('0');
    setPaidAmount(initial ? String(initial.price) : '');
    setUpgradeModal(true);
  };

  const upgradeMembership = async () => {
    const discount = Number(discountAmount);
    const amount = Number(paidAmount);
    if (!upgradePlan || upgrading) return;

    if (!Number.isFinite(discount) || discount < 0 || discount > upgradePlan.price) {
      Alert.alert('Check discount', `Enter a discount from ₹0 to ${money(upgradePlan.price)}.`);
      return;
    }

    const payable = Math.max(0, upgradePlan.price - discount);
    if (!Number.isFinite(amount) || amount < 0 || amount > payable) {
      Alert.alert('Check paid amount', `Enter an amount from ₹0 to ${money(payable)}.`);
      return;
    }

    setUpgrading(true);
    try {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + upgradePlan.duration);

      await upgradeMember({
        memberId: m.id,
        planId: upgradePlan.id,
        start: dateKey(start),
        end: dateKey(end),
        discount,
        paidAmount: amount,
      });
      setUpgradeModal(false);

      const upgradedMessage = (
        settings?.upgrade_template ||
        'Hi {name}, your membership has been upgraded to {plan}! Your new membership is valid through {expiry_date}.'
      )
        .replaceAll('{name}', m.name)
        .replaceAll('{plan}', upgradePlan.name)
        .replaceAll('{expiry_date}', dateLabel(end));

      Alert.alert(
        'Plan upgraded',
        `${m.name} is now on ${upgradePlan.name} through ${dateLabel(end)}.`,
        [
          { text: 'Done', style: 'cancel' },
          {
            text: 'Share gym pass card',
            onPress: () => sharePassCard(),
          },
          {
            text: 'WhatsApp upgrade text',
            onPress: () =>
              openWhatsAppMessage(m.phone, upgradedMessage).catch((e) =>
                Alert.alert(
                  'Could not open WhatsApp',
                  e instanceof Error
                    ? e.message
                    : 'Check the member WhatsApp number and try again.'
                )
              ),
          },
        ]
      );
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message
          : String((e as any)?.message || 'Check your connection and try again.');
      Alert.alert('Could not upgrade plan', message);
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={[S.content, { paddingTop: insets.top + 18 }]}
    >
      <View className="mb-[15px] flex-row items-center justify-between">
        <Pressable onPress={goBack} hitSlop={10} className="flex-row items-center gap-2 py-2">
          <Ionicons name="arrow-back" size={20} color={C.navy} />
          <Text className="font-bold text-navy">Member profile</Text>
        </Pressable>

        {st === 'Expired' && (
          <Pressable
            onPress={beginUpgrade}
            className="flex-row items-center gap-2 rounded-[24px] border-2 border-white bg-navy px-4 py-[10px]"
            style={{ elevation: 3 }}
          >
            <Ionicons name="cloud-upload-outline" size={17} color="white" />
            <Text className="text-[14px] font-extrabold text-white">Upgrade</Text>
          </Pressable>
        )}
      </View>

      <MemberPassCard
        ref={cardRef}
        member={m}
        gymName={settings?.gym_name}
        threshold={settings?.expiry_threshold_days ?? 7}
      />

      <Pressable
        onPress={() => sharePassCard()}
        disabled={sharingPass}
        className={`mt-[10px] flex-row items-center justify-center gap-2 rounded-[13px] bg-bondi py-[14px] ${
          sharingPass ? 'opacity-60' : ''
        }`}
      >
        <Ionicons name="logo-whatsapp" size={18} color="white" />
        <Text className="text-[13px] font-extrabold tracking-[0.4px] text-white">
          {sharingPass ? 'PREPARING GYM PASS…' : 'SHARE GYM PASS CARD ON WHATSAPP'}
        </Text>
      </Pressable>
      <View className="mb-[13px] mt-2 rounded-[12px] border border-line bg-white p-3" style={cardShadow}>
        <Text className="mb-1 text-[10px] font-extrabold tracking-[0.6px] text-muted">
          GYM PASS MESSAGE (AUTO-COPIED WHEN SHARING CARD)
        </Text>
        <Text className="text-[12px] leading-[18px] text-ink">{passMessage}</Text>
      </View>

      <View className="mb-[13px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Text className="mb-3 text-[16px] font-extrabold text-navy">Membership details</Text>
        {[
          ['Plan', m.plan],
          ['Start date', new Date(m.start).toLocaleDateString('en-IN')],
          ['Expiry date', new Date(m.end).toLocaleDateString('en-IN')],
          ['Total fee', money(m.fee - m.discount)],
          ['Paid amount', money(m.paid)],
          ['Remaining balance', money(due)],
        ].map(([k, v]) => (
          <View
            key={k}
            className="flex-row justify-between border-b border-line py-[10px]"
          >
            <Text className="text-[13px] text-muted">{k}</Text>
            <Text
              className={`text-[13px] font-bold ${
                k === 'Remaining balance' && due ? 'text-expired' : 'text-navy'
              }`}
            >
              {v}
            </Text>
          </View>
        ))}
      </View>

      <View className="mb-[14px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <View className="mb-[10px] flex-row items-center gap-[7px]">
          <Ionicons name="logo-whatsapp" color="#20A66A" size={20} />
          <Text className="text-[16px] font-extrabold text-navy">Renewal message preview</Text>
        </View>
        <Text className="rounded-[11px] bg-[#F5F8FA] p-[13px] leading-[21px] text-ink">{msg}</Text>
      </View>

      <Button
        title={sharing ? 'OPENING WHATSAPP…' : 'SEND RENEWAL MESSAGE VIA WHATSAPP'}
        onPress={send}
        disabled={sharing}
        style={{ backgroundColor: '#16A765' }}
      />

      <View className="h-[10px]" />

      <View className="flex-row items-center gap-[10px]">
        <Button
          title="EDIT MEMBER"
          outline
          onPress={() => router.push(`/members/edit/${m.id}`)}
          style={{ flex: 1 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete member"
          onPress={() =>
            Alert.alert(
              'Delete member?',
              'This permanently removes this member and related payment and attendance records.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await deleteMember(m.id);
                      router.replace('/(tabs)/members');
                    } catch (e: any) {
                      Alert.alert('Could not delete member', e.message || 'Please try again.');
                    }
                  },
                },
              ]
            )
          }
          className="h-[42px] w-[42px] items-center justify-center rounded-[12px] border border-[#FECACA] bg-[#FEF2F2]"
        >
          <Ionicons name="trash-outline" size={18} color={C.red} />
        </Pressable>
      </View>

      <Modal
        transparent
        visible={upgradeModal}
        animationType="slide"
        onRequestClose={() => setUpgradeModal(false)}
      >
        <View className="flex-1 justify-end bg-[#07142166]">
          <View
            className="max-h-[92%] rounded-t-[26px] bg-white pt-[10px]"
            style={{ paddingBottom: Math.max(insets.bottom, 14) }}
          >
            <View className="mb-4 h-[5px] w-[55px] self-center rounded-[3px] bg-[#D4DCE3]" />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}
            >
              <View className="mb-[3px] flex-row items-center justify-between">
                <Text className="text-[22px] font-extrabold text-navy">Upgrade Membership</Text>
                <Pressable onPress={() => setUpgradeModal(false)} hitSlop={12}>
                  <Ionicons name="close" size={25} color={C.muted} />
                </Pressable>
              </View>
              <Text className="mb-4 text-[14px] leading-5 text-muted">
                Select a plan and enter any discount and payment amount.
              </Text>

              <View className="mb-[18px] rounded-[12px] border border-line p-3">
                <Text className="text-[13px] text-ink">
                  Current:{' '}
                  <Text className="font-extrabold text-navy">
                    {m.plan} · Expired · {money(due)} due
                  </Text>
                </Text>
              </View>

              <Text className="mb-2 text-[16px] font-extrabold text-navy">Select New Plan</Text>
              {plans.length ? (
                plans.map((plan) => (
                  <Pressable
                    key={plan.id}
                    onPress={() => {
                      const nextDiscount = Math.min(Number(discountAmount) || 0, plan.price);
                      setUpgradePlanId(plan.id);
                      setDiscountAmount(String(nextDiscount));
                      setPaidAmount(String(Math.max(0, plan.price - nextDiscount)));
                    }}
                    className={`mb-[9px] flex-row items-center justify-between rounded-[12px] p-[13px] ${
                      upgradePlanId === plan.id
                        ? 'border-2 border-bondi'
                        : 'border border-line'
                    }`}
                  >
                    <Text className="flex-1 text-[14px] font-bold text-ink">
                      {plan.name} ({plan.duration} days) — {money(plan.price)}
                    </Text>
                    <Ionicons
                      name={upgradePlanId === plan.id ? 'checkmark-circle' : 'ellipse-outline'}
                      size={21}
                      color={upgradePlanId === plan.id ? C.blue : C.muted}
                    />
                  </Pressable>
                ))
              ) : (
                <Text className="my-[14px] text-muted">No active plans are available.</Text>
              )}

              <Field
                label="DISCOUNT (₹)"
                value={discountAmount}
                onChangeText={(value) => {
                  setDiscountAmount(value);
                  const discount = Number(value);
                  if (upgradePlan && Number.isFinite(discount) && discount >= 0) {
                    setPaidAmount(String(Math.max(0, upgradePlan.price - discount)));
                  }
                }}
                keyboardType="numeric"
                placeholder="0"
              />
              {upgradePlan && (
                <Text className="-mt-2 mb-3 text-[12px] text-muted">
                  Price after discount:{' '}
                  {money(Math.max(0, upgradePlan.price - (Number(discountAmount) || 0)))}
                </Text>
              )}

              <Field
                label="PAID AMOUNT (₹)"
                value={paidAmount}
                onChangeText={setPaidAmount}
                keyboardType="numeric"
                placeholder={
                  upgradePlan
                    ? String(Math.max(0, upgradePlan.price - (Number(discountAmount) || 0)))
                    : '0'
                }
              />
              {upgradePlan && (
                <Text className="-mt-2 mb-[14px] text-[12px] text-muted">
                  Remaining balance:{' '}
                  {money(
                    Math.max(
                      0,
                      upgradePlan.price - (Number(discountAmount) || 0) - (Number(paidAmount) || 0)
                    )
                  )}
                </Text>
              )}

              <Button
                title={upgrading ? 'UPGRADING…' : 'UPGRADE MEMBERSHIP'}
                onPress={upgradeMembership}
                disabled={!upgradePlan || upgrading}
              />
              <Pressable onPress={() => setUpgradeModal(false)} className="items-center p-[13px]">
                <Text className="font-bold text-muted">Cancel</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
