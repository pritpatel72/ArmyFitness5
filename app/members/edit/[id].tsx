import React, { useState } from 'react';
import { ScrollView, Alert, Pressable, View, Text, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../../services/store';
import { S, Header, Field, Button, C, cardShadow } from '../../../components/common/ui';
import MemberAvatar from '../../../components/members/MemberAvatar';
import { uploadCompressedMemberPhoto } from '../../../services/photos';
import { saveLocalMemberPhoto } from '../../../services/memberPhotos';

export default function EditMember() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { members, updateMember, reload } = useData();
  const router = useRouter();
  const m = members.find((x) => x.id === id);

  const [name, setName] = useState(m?.name || '');
  const [phone, setPhone] = useState(m?.phone || '');
  const [notes, setNotes] = useState(m?.notes || '');
  const [photo, setPhoto] = useState(m?.photo);
  const [photoMimeType, setPhotoMimeType] = useState<string | undefined>();
  const [photoSource, setPhotoSource] = useState<'camera' | 'gallery' | undefined>();
  const [saving, setSaving] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/members/${id}`);
  };

  if (!m) {
    return (
      <ScrollView
        className="flex-1 bg-surface"
        contentContainerStyle={[S.content, { paddingTop: insets.top + 18 }]}
      >
        <Header title="Member not found" />
        <Button title="BACK TO MEMBERS" onPress={() => router.replace('/(tabs)/members')} />
      </ScrollView>
    );
  }

  const pick = async (camera = false) => {
    if (processingPhoto || saving) return;
    setProcessingPhoto(true);
    try {
      const permission = camera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission needed',
          camera ? 'Allow camera access to take a member photo.' : 'Allow photo access to choose a member photo.'
        );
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

  const choosePhoto = () =>
    Alert.alert('Member photo', 'Choose a photo source', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Take photo', onPress: () => pick(true) },
      { text: 'Choose from gallery', onPress: () => pick(false) },
    ]);

  const save = async () => {
    if (saving || processingPhoto) return;
    if (!name.trim() || phone.replace(/\D/g, '').length < 10) {
      Alert.alert('Check member details', 'Enter a name and a valid phone number.');
      return;
    }

    setSaving(true);
    try {
      const changedPhoto = photo ? !photo.startsWith('http') || photo !== m.photo : false;
      const photoUrl =
        changedPhoto && photo ? await uploadCompressedMemberPhoto(photo, photoMimeType) : photo;

      await updateMember({ ...m, name: name.trim(), phone, notes, photo: photoUrl });

      if (changedPhoto && photo) {
        try {
          await saveLocalMemberPhoto(m.id, photo);
          await reload();
        } catch (error) {
          console.warn('Could not cache member photo on this phone', error);
        }
      }

      Alert.alert('Member updated', 'Your changes have been saved.');
      router.back();
    } catch (e) {
      Alert.alert(
        'Could not update member',
        e instanceof Error ? e.message : 'Check your connection and try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={[
        S.content,
        { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) + 20 },
      ]}
    >
      <View className="mb-[18px] flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back to member profile"
          onPress={goBack}
          hitSlop={8}
          className="mr-3 h-[42px] w-[42px] items-center justify-center rounded-[13px] border border-line bg-white"
        >
          <Ionicons name="arrow-back" size={20} color={C.navy} />
        </Pressable>
        <View className="flex-1">
          <Text className="text-[25px] font-extrabold tracking-[-0.5px] text-navy">Edit member</Text>
          <Text className="mt-[3px] text-[13px] text-muted">{m.memberCode || m.id}</Text>
        </View>
      </View>

      <Pressable
        disabled={processingPhoto || saving}
        onPress={choosePhoto}
        className="mb-[14px] items-center rounded-[18px] border border-[#EAF0F3] bg-white px-4 py-[18px]"
        style={cardShadow}
      >
        {processingPhoto ? (
          <ActivityIndicator color={C.blue} />
        ) : (
          <MemberAvatar name={name || m.name} photo={photo} size={78} />
        )}
        <View className="flex-row items-center gap-[5px]">
          <Ionicons name="camera-outline" size={15} color={C.blue} />
          <Text className="text-[12px] font-extrabold text-bondi">
            {processingPhoto
              ? 'CHOOSING PHOTO…'
              : photoSource === 'camera'
                ? 'PHOTO CAPTURED · CHANGE'
                : photoSource === 'gallery'
                  ? 'PHOTO SELECTED · CHANGE'
                  : photo
                    ? 'CHANGE PHOTO'
                    : 'ADD MEMBER PHOTO'}
          </Text>
        </View>
      </Pressable>

      <View className="rounded-[18px] border border-[#EAF0F3] bg-white p-4" style={cardShadow}>
        <Field label="FULL NAME" value={name} onChangeText={setName} />
        <Field label="MOBILE NUMBER" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Field label="NOTES" value={notes} onChangeText={setNotes} multiline />
        {saving ? (
          <ActivityIndicator color={C.blue} />
        ) : (
          <Button title="SAVE CHANGES" onPress={save} disabled={processingPhoto} />
        )}
      </View>
    </ScrollView>
  );
}
