import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  Pressable,
  Modal,
  TextInput,
  Share,
  Alert,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData, BackupTables, GymSettings } from '../../services/store';
import { C, S, Header, Button, cardShadow } from '../../components/common/ui';
import { supabase } from '../../services/supabase';

const TABLES = ['members', 'membership_plans', 'payments', 'attendance', 'app_settings'] as const;

async function allRows(table: string) {
  const all: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table as any)
      .select('*')
      .range(from, from + 999);
    if (error) throw error;
    all.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  return all;
}

async function shareText(filename: string, content: string, mimeType: string) {
  const uri = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType, dialogTitle: `Share ${filename}` });
  } else {
    await Share.share({ message: content, title: filename });
  }
}

export default function Settings() {
  const insets = useSafeAreaInsets();
  const {
    plans,
    settings,
    session,
    signOut,
    addPlan,
    updatePlan,
    deletePlan,
    updateSettings,
    restore: restoreStore,
  } = useData();

  const [messageModal, setMessageModal] = useState(false);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageKind, setMessageKind] = useState<'renewal' | 'welcome' | 'upgrade'>('renewal');
  const [modal, setModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [duration, setDuration] = useState('30');
  const [price, setPrice] = useState('2500');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [backupPreview, setBackupPreview] = useState<BackupTables | null>(null);
  const [business, setBusiness] = useState(false);
  const [bio, setBio] = useState(false);
  const [notify, setNotify] = useState(true);

  useEffect(() => {
    if (settings) {
      setBusiness(settings.whatsapp_type === 'business');
      setNotify(settings.notifications_enabled);
    }
  }, [settings]);

  const exportData = async () => {
    try {
      const values = await Promise.all(TABLES.map(allRows));
      const tables = Object.fromEntries(TABLES.map((key, i) => [key, values[i]]));
      await shareText(
        `thearmyfitness-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(
          { app: 'TheArmyFitness', version: 1, exported_at: new Date().toISOString(), tables },
          null,
          2
        ),
        'application/json'
      );
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : 'Could not read your database.');
    }
  };

  const chooseBackup = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json', 'application/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled) return;

      const text = await FileSystem.readAsStringAsync(picked.assets[0].uri);
      const parsed = JSON.parse(text);
      const tables = parsed.tables || parsed;

      if (!tables || !TABLES.every((t) => Array.isArray(tables[t]))) {
        throw new Error('This file is missing one or more required tables.');
      }

      if (
        !tables.membership_plans.every((p: any) => p.id && p.name && Number(p.duration_days) > 0) ||
        !tables.members.every(
          (m: any) => m.id && m.member_code && m.full_name && m.start_date && m.end_date
        )
      ) {
        throw new Error('The backup has invalid plan or member records.');
      }

      const memberIds = new Set(tables.members.map((m: any) => m.id));
      const planIds = new Set(tables.membership_plans.map((p: any) => p.id));

      if (tables.members.length !== memberIds.size || tables.membership_plans.length !== planIds.size) {
        throw new Error('The backup contains duplicate member or plan IDs.');
      }

      if (
        !tables.payments.every(
          (p: any) => p.id && memberIds.has(p.member_id) && Number(p.amount) > 0
        ) ||
        !tables.attendance.every((a: any) => a.id && memberIds.has(a.member_id)) ||
        !tables.app_settings.every((a: any) => a.id)
      ) {
        throw new Error('The backup has invalid payment, attendance or settings records.');
      }

      if (tables.members.some((m: any) => m.plan_id && !planIds.has(m.plan_id))) {
        throw new Error('A member refers to a membership plan missing from this backup.');
      }

      setBackupPreview(tables as BackupTables);
    } catch (e) {
      if (e instanceof Error) Alert.alert('Invalid backup', e.message);
    }
  };

  const confirmRestore = () => {
    if (!backupPreview) return;
    Alert.alert(
      'Restore backup?',
      `${backupPreview.members.length.toLocaleString()} Members, ${backupPreview.membership_plans.length.toLocaleString()} Plans, ${backupPreview.payments.length.toLocaleString()} Payments, ${backupPreview.attendance.length.toLocaleString()} Attendance records and ${backupPreview.app_settings.length} Settings record(s). Records with matching IDs will be updated; duplicates will not be created.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            setRestoreBusy(true);
            try {
              await restoreStore(backupPreview);
              setBackupPreview(null);
              Alert.alert('Restore complete', 'All records are synced and the screens have been refreshed.');
            } catch (e) {
              Alert.alert('Restore failed', e instanceof Error ? e.message : 'Could not import backup.');
            } finally {
              setRestoreBusy(false);
            }
          },
        },
      ]
    );
  };

  const savePlan = async () => {
    if (!planName.trim() || Number(duration) <= 0 || Number(price) < 0) {
      Alert.alert('Check plan details', 'Enter a name, duration and price.');
      return;
    }

    try {
      const value = { name: planName.trim(), duration: Number(duration), price: Number(price) };
      if (editingPlan) await updatePlan({ id: editingPlan, ...value });
      else await addPlan(value);

      setPlanName('');
      setDuration('30');
      setPrice('2500');
      setEditingPlan(null);
      setModal(false);
    } catch (e) {
      Alert.alert('Could not save plan', e instanceof Error ? e.message : 'Check your connection.');
    }
  };

  const confirmDeletePlan = (plan: (typeof plans)[number]) =>
    Alert.alert(
      'Delete membership plan?',
      `${plan.name} will be removed from new member choices. If current members use it, the plan will be archived so their membership details stay intact.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const result = await deletePlan(plan.id);
              Alert.alert(
                result.archived ? 'Plan archived' : 'Plan deleted',
                result.archived
                  ? `${plan.name} is still attached to ${result.memberCount} member(s), so it was archived and hidden from new memberships.`
                  : `${plan.name} was deleted.`
              );
            } catch (e) {
              Alert.alert(
                'Could not delete plan',
                e instanceof Error ? e.message : 'Check your connection and try again.'
              );
            }
          },
        },
      ]
    );

  const savePref = async (p: Partial<GymSettings>) => {
    try {
      await updateSettings(p);
    } catch (e) {
      Alert.alert('Could not save setting', e instanceof Error ? e.message : 'Check your connection.');
    }
  };

  const saveMessage = async () => {
    try {
      const patch =
        messageKind === 'welcome'
          ? { welcome_template: messageDraft.trim() }
          : messageKind === 'upgrade'
            ? { upgrade_template: messageDraft.trim() }
            : { whatsapp_template: messageDraft.trim() };
      await updateSettings(patch);
      setMessageModal(false);
      Alert.alert('Message saved', 'Your WhatsApp message is synced across your phones.');
    } catch (e) {
      Alert.alert('Could not save message', e instanceof Error ? e.message : 'Check your connection.');
    }
  };

  const openMessage = (kind: 'renewal' | 'welcome' | 'upgrade') => {
    setMessageKind(kind);
    setMessageDraft(
      kind === 'welcome'
        ? settings?.welcome_template ||
            'Hi {name}, welcome! Your {plan} membership starts {start_date} and expires {expiry_date}.'
        : kind === 'upgrade'
          ? settings?.upgrade_template ||
            'Hi {name}, your {plan} membership is renewed through {expiry_date}.'
          : settings?.whatsapp_template ||
            'Hello {name}, your membership will expire on {expiry_date}. Your balance is {balance}.'
    );
    setMessageModal(true);
  };

  const openPlan = (plan?: (typeof plans)[number]) => {
    setEditingPlan(plan?.id || null);
    setPlanName(plan?.name || '');
    setDuration(String(plan?.duration || 30));
    setPrice(String(plan?.price ?? 2500));
    setModal(true);
  };

  const Row = ({
    icon,
    title,
    subtitle,
    children,
  }: {
    icon: any;
    title: string;
    subtitle?: string;
    children?: React.ReactNode;
  }) => (
    <View className="flex-row items-center border-b border-line py-3">
      <View className="mr-[11px] h-[37px] w-[37px] items-center justify-center rounded-[11px] bg-mist">
        <Ionicons name={icon} size={18} color={C.blue} />
      </View>
      <View className="flex-1">
        <Text className="text-[14px] font-bold text-navy">{title}</Text>
        {subtitle && <Text className="mt-[3px] text-[11px] text-muted">{subtitle}</Text>}
      </View>
      {children}
    </View>
  );

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={[S.content, { paddingTop: insets.top + 18 }]}
    >
      <Header title="Settings" subtitle="One account · synced across your phones" />

      <View className="mb-[13px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Text className="mb-3 text-[16px] font-extrabold text-navy">Data backup</Text>
        <Pressable
          onPress={exportData}
          className="mb-[9px] flex-row items-center justify-center gap-2 rounded-[12px] border border-bondi p-3"
        >
          <Ionicons name="cloud-download-outline" size={18} color={C.blue} />
          <Text className="font-extrabold text-bondi">Export full JSON backup</Text>
        </Pressable>
        <Pressable
          onPress={chooseBackup}
          className="flex-row items-center justify-center gap-2 rounded-[12px] border border-line p-3"
        >
          <Ionicons name="cloud-upload-outline" size={18} color={C.navy} />
          <Text className="font-extrabold text-navy">Restore JSON backup</Text>
        </Pressable>
        <Text className="mt-[9px] text-[11px] leading-4 text-muted">
          JSON includes members, plans, payments, attendance and gym settings. Restore matches record
          IDs and safely updates in batches.
        </Text>
      </View>

      <View className="mb-[13px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Text className="mb-3 text-[16px] font-extrabold text-navy">WhatsApp renewal message</Text>
        <View className="mb-[10px] flex-row rounded-[11px] bg-[#F0F4F6] p-1">
          {[
            ['WhatsApp', false],
            ['WhatsApp Business', true],
          ].map(([x, v]) => (
            <Pressable
              key={String(x)}
              onPress={() => {
                const b = Boolean(v);
                setBusiness(b);
                savePref({ whatsapp_type: b ? 'business' : 'whatsapp' });
              }}
              className={`flex-1 items-center rounded-[8px] p-[9px] ${
                business === Boolean(v) ? 'bg-white' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-[12px] font-bold ${
                  business === Boolean(v) ? 'text-navy' : 'text-muted'
                }`}
              >
                {x}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text className="text-[13px] leading-5 text-ink">
          {settings?.whatsapp_template ||
            'Hello {name}, your membership will expire on {expiry_date}. Your balance is {balance}.'}
        </Text>
        <Pressable
          onPress={() => openMessage('renewal')}
          className="flex-row items-center gap-[6px] self-start pt-3"
        >
          <Ionicons name="create-outline" size={16} color={C.blue} />
          <Text className="text-[12px] font-extrabold text-bondi">Edit renewal message</Text>
        </Pressable>
        <Pressable
          onPress={() => openMessage('welcome')}
          className="flex-row items-center gap-[6px] self-start pt-3"
        >
          <Ionicons name="create-outline" size={16} color={C.blue} />
          <Text className="text-[12px] font-extrabold text-bondi">Edit welcome message</Text>
        </Pressable>
        <Pressable
          onPress={() => openMessage('upgrade')}
          className="flex-row items-center gap-[6px] self-start pt-3"
        >
          <Ionicons name="create-outline" size={16} color={C.blue} />
          <Text className="text-[12px] font-extrabold text-bondi">Edit upgrade message</Text>
        </Pressable>
      </View>

      <View className="mb-[13px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <View className="flex-row items-center justify-between">
          <Text className="text-[16px] font-extrabold text-navy">Membership plans</Text>
          <Pressable onPress={() => openPlan()} className="flex-row items-center gap-1">
            <Ionicons name="add-circle" size={18} color={C.blue} />
            <Text className="text-[12px] font-extrabold text-bondi">
              {editingPlan ? 'Edit plan' : 'Add plan'}
            </Text>
          </Pressable>
        </View>
        {plans.map((p) => (
          <Row
            key={p.id}
            icon="barbell-outline"
            title={p.name}
            subtitle={p.duration + ' days · ₹' + p.price.toLocaleString('en-IN')}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Edit ' + p.name}
              onPress={() => openPlan(p)}
              hitSlop={10}
              className="p-[7px]"
            >
              <Ionicons name="create-outline" size={18} color={C.blue} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Delete ' + p.name}
              onPress={() => confirmDeletePlan(p)}
              hitSlop={10}
              className="ml-[6px] p-[7px]"
            >
              <Ionicons name="trash-outline" size={18} color={C.red} />
            </Pressable>
          </Row>
        ))}
      </View>

      <View className="mb-[13px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Text className="mb-3 text-[16px] font-extrabold text-navy">Member status & notifications</Text>
        <Row icon="time-outline" title="Expiring soon threshold" subtitle="Days before expiry reminder">
          <TextInput
            keyboardType="number-pad"
            defaultValue={String(settings?.expiry_threshold_days ?? 7)}
            onEndEditing={(e) => savePref({ expiry_threshold_days: Number(e.nativeEvent.text) || 0 })}
            className="w-[58px] rounded-[9px] border border-line p-2 text-center font-extrabold text-navy"
          />
        </Row>
        <Row icon="notifications-outline" title="Expiry reminders">
          <Switch
            value={notify}
            onValueChange={(v) => {
              setNotify(v);
              savePref({ notifications_enabled: v });
            }}
            trackColor={{ true: C.blue }}
          />
        </Row>
        <Row icon="finger-print-outline" title="Biometric lock">
          <Switch value={bio} onValueChange={setBio} trackColor={{ true: C.blue }} />
        </Row>
      </View>

      <View className="mb-[15px] rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Text className="mb-3 text-[16px] font-extrabold text-navy">Signed in</Text>
        <Text className="mb-3 text-[13px] text-muted">{session?.user.email}</Text>
        <Button
          title="SIGN OUT"
          outline
          onPress={() => signOut().catch((e) => Alert.alert('Sign out failed', e.message))}
        />
      </View>

      <Modal transparent visible={modal} animationType="fade" onRequestClose={() => setModal(false)}>
        <View className="flex-1 justify-center bg-[#102A4366] p-[22px]">
          <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
            <View className="mb-[17px] flex-row items-center justify-between">
              <Text className="text-[19px] font-extrabold text-navy">
                {editingPlan ? 'Edit plan' : 'Add plan'}
              </Text>
              <Pressable onPress={() => setModal(false)}>
                <Ionicons name="close" size={22} color={C.muted} />
              </Pressable>
            </View>
            <Text className="mb-[7px] text-[12px] font-bold text-muted">PLAN NAME</Text>
            <TextInput
              value={planName}
              onChangeText={setPlanName}
              placeholder="e.g. Annual Pro"
              className="mb-[14px] rounded-[12px] border border-line bg-white px-[14px] py-[13px] text-[15px] text-ink"
            />
            <Text className="mb-[7px] text-[12px] font-bold text-muted">DURATION (DAYS)</Text>
            <TextInput
              value={duration}
              onChangeText={setDuration}
              keyboardType="numeric"
              className="mb-[14px] rounded-[12px] border border-line bg-white px-[14px] py-[13px] text-[15px] text-ink"
            />
            <Text className="mb-[7px] text-[12px] font-bold text-muted">PRICE (₹)</Text>
            <TextInput
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
              className="mb-[14px] rounded-[12px] border border-line bg-white px-[14px] py-[13px] text-[15px] text-ink"
            />
            <Button title={editingPlan ? 'UPDATE PLAN' : 'SAVE PLAN'} onPress={savePlan} />
          </View>
        </View>
      </Modal>

      <Modal
        transparent
        visible={!!backupPreview}
        animationType="fade"
        onRequestClose={() => setBackupPreview(null)}
      >
        <View className="flex-1 justify-center bg-[#102A4366] p-[22px]">
          <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
            <Text className="mb-2 text-[19px] font-extrabold text-navy">Restore preview</Text>
            <Text className="mb-[17px] leading-[22px] text-muted">
              {backupPreview?.members.length.toLocaleString()} Members ·{' '}
              {backupPreview?.membership_plans.length} Plans ·{' '}
              {backupPreview?.payments.length.toLocaleString()} Payments ·{' '}
              {backupPreview?.attendance.length.toLocaleString()} Attendance entries
            </Text>
            {restoreBusy ? (
              <ActivityIndicator color={C.blue} />
            ) : (
              <Button title="CONFIRM RESTORE" onPress={confirmRestore} />
            )}
            <Pressable onPress={() => setBackupPreview(null)} className="items-center p-3">
              <Text className="font-bold text-muted">Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        transparent
        visible={messageModal}
        animationType="fade"
        onRequestClose={() => setMessageModal(false)}
      >
        <View className="flex-1 justify-center bg-[#102A4366] p-[22px]">
          <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="text-[18px] font-extrabold text-navy">
                {messageKind === 'welcome'
                  ? 'Edit welcome message'
                  : messageKind === 'upgrade'
                    ? 'Edit upgrade message'
                    : 'Edit renewal message'}
              </Text>
              <Pressable onPress={() => setMessageModal(false)}>
                <Ionicons name="close" size={22} color={C.muted} />
              </Pressable>
            </View>
            <Text className="mb-[10px] text-[12px] leading-[18px] text-muted">
              Personalize the WhatsApp text. Keep placeholders such as {'{name}'}, {'{expiry_date}'} and{' '}
              {'{balance}'} to fill in member details automatically.
            </Text>
            <TextInput
              multiline
              value={messageDraft}
              onChangeText={setMessageDraft}
              textAlignVertical="top"
              placeholder="Type your renewal message"
              className="mb-3 min-h-[130px] rounded-[12px] border border-line bg-white px-[14px] py-[13px] text-[15px] leading-[21px] text-ink"
            />
            <Button title="SAVE MESSAGE" onPress={saveMessage} />
            <Pressable onPress={() => setMessageModal(false)} className="items-center p-3">
              <Text className="font-bold text-muted">Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
