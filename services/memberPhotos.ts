import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const PHOTO_MAP_KEY = 'member-photo-files-v1';

async function readPhotoMap(): Promise<Record<string, string>> {
  const value = await AsyncStorage.getItem(PHOTO_MAP_KEY);
  if (!value) return {};
  try {
    return JSON.parse(value) as Record<string, string>;
  } catch {
    return {};
  }
}

export async function getMemberPhotoMap() {
  return readPhotoMap();
}

export async function saveLocalMemberPhoto(memberId: string, sourceUri: string) {
  const root = FileSystem.documentDirectory;
  if (!root) throw new Error('Local photo storage is unavailable on this device.');

  const directory = `${root}member-photos/`;
  const directoryInfo = await FileSystem.getInfoAsync(directory);
  if (!directoryInfo.exists) await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const candidate = sourceUri.split('?')[0].split('.').pop()?.toLowerCase();
  const extension = candidate && ['jpg', 'jpeg', 'png', 'webp'].includes(candidate) ? candidate : 'jpg';
  const destination = `${directory}${memberId}-${Date.now()}.${extension}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destination });

  const photos = await readPhotoMap();
  const previous = photos[memberId];
  photos[memberId] = destination;
  await AsyncStorage.setItem(PHOTO_MAP_KEY, JSON.stringify(photos));

  if (previous && previous !== destination && previous.startsWith(directory)) {
    await FileSystem.deleteAsync(previous, { idempotent: true }).catch(() => undefined);
  }
}

export async function removeLocalMemberPhoto(memberId: string) {
  const photos = await readPhotoMap();
  const previous = photos[memberId];
  delete photos[memberId];
  await AsyncStorage.setItem(PHOTO_MAP_KEY, JSON.stringify(photos));
  if (previous) await FileSystem.deleteAsync(previous, { idempotent: true }).catch(() => undefined);
}
