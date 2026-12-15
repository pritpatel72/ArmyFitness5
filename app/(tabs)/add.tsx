import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  Pressable,
  Alert,
  Modal,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../services/store';
import { C, S, Header, Field, Button, cardShadow } from '../../components/common/ui';
import { uploadCompressedMemberPhoto } from '../../services/photos';
import { saveLocalMemberPhoto } from '../../services/memberPhotos';
import { openWhatsAppMessage } from '../../services/whatsapp';
import { money } from '../../types';

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;

const formatDate = (date: Date) =>
  date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function AddMember() {
  const insets = useSafeAreaInsets();
  const saveLock = useRef(false);
  const [saving, setSaving] = useState(false);
  const { plans, settings, addMember, reload } = useData();
  const router = useRouter();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [discount, setDiscount] = useState('0');
  const [paid, setPaid] = useState('');
  const [planId, setPlanId] = useState(plans[0]?.id || '');
  const [photo, setPhoto] = useState<string | undefined>();
  const [photoMimeType, setPhotoMimeType] = useState<string | undefined>();
  const [photoSource, setPhotoSource] = useState<'camera' | 'gallery' | undefined>();
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const plan = plans.find((p) => p.id === planId) || plans[0];

  const [startDate, setStartDate] = useState(() => new Date());
  const [initialEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + (plans[0]?.duration || 30));
    return d;
  });
  const [endDate, setEndDate] = useState(initialEnd);
  const [customEnd, setCustomEnd] = useState(false);
  const [dateTarget, setDateTarget] = useState<'start' | 'end' | null>(null);

  const fee = plan?.price || 0;
  const balance = Math.max(0, fee - Number(discount || 0) - Number(paid || 0));

  useEffect(() => {
    if (!customEnd) {
      const next = new Date(startDate);
      next.setDate(next.getDate() + (plan?.duration || 30));
      setEndDate(next);
    }
  }, [plan?.id, plan?.duration, startDate, customEnd]);

  const pick = async (camera = false) => {
    if (processingPhoto || saving) return;
    setProcessingPhoto(true);
    try {
      const perm = camera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow access to choose a member photo.');
        return;
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });

      if (!result.canceled) {
        setPhoto(result.assets[0].uri);
        setPhotoMimeType(result.assets[0].mimeType);
        setPhotoSource(camera ? 'camera' : 'gallery');
      }
    } catch (e) {
      Alert.alert(
        'Could not choose photo',
        e instanceof Error ? e.message : 'Try choosing the photo again.'
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const save = async () => {
    if (saveLock.current || processingPhoto) return;
    if (!name.trim() || phone.replace(/\D/g, '').length < 10) {
      Alert.alert('Check member details', 'Enter a name and a valid 10-digit phone number.');
      return;
    }

    saveLock.current = true;
    setSaving(true);
    try {
      const memberName = name.trim();
      const memberPhone = phone;
      const memberPlan = plan?.name || 'Monthly Plan';
      const sharedPhoto = photo ? await uploadCompressedMemberPhoto(photo, photoMimeType) : undefined;
      const memberId = await addMember({
        name: memberName,
        phone: memberPhone,
        plan: memberPlan,
        planId: plan?.id,
        start: dateKey(startDate),
        end: dateKey(endDate),
        fee,
        paid: Number(paid) || 0,
        discount: Number(discount) || 0,
        notes,
        photo: sharedPhoto,
      });

      if (photo) {
        try {
          await saveLocalMemberPhoto(memberId, photo);
          await reload();
        } catch (error) {
          console.warn('Could not cache member photo on this phone', error);
        }
      }

      const welcomeMessage = (
        settings?.welcome_template ||
        'Hi {name}, welcome to The Army Fitness! Your {plan} membership is active from {start_date} to {expiry_date}. See you at the gym!'
      )
        .replaceAll('{name}', memberName)
        .replaceAll('{plan}', memberPlan)
        .replaceAll('{start_date}', formatDate(startDate))
        .replaceAll('{expiry_date}', formatDate(endDate));

      setName('');
      setPhone('');
      setPaid('');
      setNotes('');
      setPhoto(undefined);
      setPhotoMimeType(undefined);

      Alert.alert('Member saved', `${memberName} has been added to your directory.`, [
        { text: 'Later', style: 'cancel', onPress: () => router.push('/(tabs)/members') },
        {
          text: 'Share gym pass',
          onPress: () =>
            router.push({ pathname: '/members/[id]', params: { id: memberId, sharePass: '1' } }),
        },
        {
          text: 'Send welcome text',
          onPress: () =>
            openWhatsAppMessage(memberPhone, welcomeMessage)
              .then(() => router.push('/(tabs)/members'))
              .catch((e) => {
                Alert.alert(
                  'Could not open WhatsApp',
                  e instanceof Error
                    ? e.message
                    : 'Check the member WhatsApp number and try again.'
                );
                router.push('/(tabs)/members');
              }),
        },
      ]);
    } catch (e) {
      Alert.alert(
        'Could not save member',
        e instanceof Error ? e.message : 'Check your connection and try again.'
      );
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const changeDate = (event: any, selected?: Date) => {
    if (selected) {
      if (dateTarget === 'start') {
        setStartDate(selected);
        if (!customEnd) {
          const next = new Date(selected);
          next.setDate(next.getDate() + (plan?.duration || 30));
          setEndDate(next);
        }
      } else if (dateTarget === 'end') {
        setEndDate(selected);
        setCustomEnd(true);
      }
    }
    if (Platform.OS === 'android' || event?.type === 'dismissed') {
      setDateTarget(null);
    }
  };

  const currentDate = dateTarget === 'start' ? startDate : endDate;

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={[S.content, { paddingTop: insets.top + 18 }]}
    >
      <Header title="Add new member" subtitle="Create a membership profile" />

      <Pressable
        disabled={processingPhoto || saving}
        onPress={() =>
          Alert.alert('Member photo', 'Choose an option', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Take photo', onPress: () => pick(true) },
            { text: 'Choose from gallery', onPress: () => pick(false) },
          ])
        }
        className="mb-[17px] items-center rounded-[18px] border border-[#EAF0F3] bg-[#F9FCFE] px-4 py-5"
        style={cardShadow}
      >
        <View className="mb-2 h-16 w-16 items-center justify-center rounded-[40px] border-2 border-white bg-mist">
          {processingPhoto ? (
            <ActivityIndicator color={C.blue} />
          ) : photo ? (
            <Image source={{ uri: photo }} className="h-16 w-16 rounded-[40px]" />
          ) : (
            <Ionicons name="camera" size={24} color={C.blue} />
          )}
        </View>
        <Text className="font-extrabold text-navy">
          {processingPhoto
            ? 'Choosing photo…'
            : photo
              ? photoSource === 'camera'
                ? 'Photo captured · Tap to change'
                : 'Photo selected · Tap to change'
              : 'Take photo · Choose from gallery'}
        </Text>
        <Text className="mt-[3px] text-[13px] text-muted">
          {photo ? 'Photo uploads when you save the member' : 'Add a profile photo (optional)'}
        </Text>
      </Pressable>

      <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Field label="FULL NAME" value={name} onChangeText={setName} placeholder="e.g. Aarav Patel" />
        <Field
          label="MOBILE NUMBER"
          value={phone}
          onChangeText={setPhone}
          placeholder="+91 98765 43210"
          keyboardType="phone-pad"
        />

        <Text className="mb-[7px] text-[12px] font-bold text-muted">MEMBERSHIP PLAN</Text>
        {plans.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => setPlanId(p.id)}
            className="flex-row items-center justify-between border-b border-line py-3"
          >
            <View>
              <Text className="text-[14px] font-bold text-ink">{p.name}</Text>
              <Text className="mt-[3px] text-[11px] text-muted">
                {p.duration} days · {money(p.price)}
              </Text>
            </View>
            <Ionicons
              name={planId === p.id ? 'radio-button-on' : 'radio-button-off'}
              size={19}
              color={planId === p.id ? C.blue : '#AAB5BD'}
            />
          </Pressable>
        ))}

        <View className="h-[15px]" />
        <Field
          label="FESTIVAL OFFER / DISCOUNT (₹)"
          value={discount}
          onChangeText={setDiscount}
          keyboardType="numeric"
          placeholder="0"
        />

        <View className="flex-row gap-[10px]">
          <View className="flex-1">
            <Text className="mb-[7px] text-[12px] font-bold text-muted">START DATE</Text>
            <Pressable
              onPress={() => setDateTarget('start')}
              className="mb-[14px] flex-row items-center justify-between rounded-[12px] border border-line p-[13px]"
            >
              <Text className="text-ink">{formatDate(startDate)}</Text>
              <Ionicons name="calendar-outline" size={17} color={C.blue} />
            </Pressable>
          </View>
          <View className="flex-1">
            <Text className="mb-[7px] text-[12px] font-bold text-muted">END DATE</Text>
            <Pressable
              onPress={() => setDateTarget('end')}
              className="mb-[14px] flex-row items-center justify-between rounded-[12px] border border-line p-[13px]"
            >
              <Text className="text-ink">{formatDate(endDate)}</Text>
              <Ionicons name="calendar-outline" size={17} color={C.blue} />
            </Pressable>
          </View>
        </View>

        <View className="mb-[14px] flex-row justify-between rounded-[11px] bg-mist p-[13px]">
          <Text className="font-bold text-navy">Total fee after discount</Text>
          <Text className="font-extrabold text-bondi">
            {money(Math.max(0, fee - Number(discount || 0)))}
          </Text>
        </View>

        <Field
          label="INITIAL PAID (₹)"
          value={paid}
          onChangeText={setPaid}
          keyboardType="numeric"
          placeholder="0"
        />

        <View
          className={`mb-[15px] flex-row justify-between rounded-[12px] p-[14px] ${
            balance ? 'bg-[#FFF7E5]' : 'bg-[#E9F9F2]'
          }`}
        >
          <View>
            <Text className="text-[12px] text-muted">REMAINING BALANCE</Text>
            <Text
              className={`mt-1 text-[19px] font-extrabold ${
                balance ? 'text-warning' : 'text-active'
              }`}
            >
              {money(balance)}
            </Text>
          </View>
          <Ionicons
            name={balance ? 'alert-circle-outline' : 'checkmark-circle-outline'}
            size={23}
            color={balance ? C.orange : C.green}
          />
        </View>

        <Field
          label="NOTES"
          value={notes}
          onChangeText={setNotes}
          placeholder="Training preferences, notes..."
          multiline
        />
        <Button
          title={processingPhoto ? 'SELECTING PHOTO…' : saving ? 'SAVING…' : 'SAVE MEMBER'}
          onPress={save}
          disabled={saving || processingPhoto}
        />
      </View>

      <Modal
        transparent
        visible={dateTarget !== null}
        animationType="fade"
        onRequestClose={() => setDateTarget(null)}
      >
        <View className="flex-1 justify-center bg-[#102A4366] p-[22px]">
          <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
            <Text className="mb-[10px] text-[16px] font-extrabold text-navy">
              {dateTarget === 'start' ? 'Choose start date' : 'Choose end date'}
            </Text>
            <DateTimePicker
              value={currentDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'calendar'}
              onChange={changeDate}
              minimumDate={dateTarget === 'end' ? startDate : undefined}
            />
            {Platform.OS === 'ios' && <Button title="DONE" onPress={() => setDateTarget(null)} />}
            <Pressable onPress={() => setDateTarget(null)} className="items-center p-3">
              <Text className="font-bold text-muted">Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
