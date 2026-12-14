import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const DIRECT_UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function photoTypeFromUri(uri: string) {
  const extension = uri.split('?')[0].split('.').pop()?.toLowerCase();
  if (extension === 'png') return 'image/png';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  return undefined;
}

export async function compressMemberPhoto(uri: string) {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  let sourceUri = uri;
  let width = Math.min(1200, original.width);
  let quality = 0.78;

  while (true) {
    const image = await ImageManipulator.manipulate(sourceUri).resize({ width }).renderAsync();
    const file = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG });
    const info = await FileSystem.getInfoAsync(file.uri);
    if (!info.exists) throw new Error('Could not read the compressed photo.');
    if (info.size <= MAX_PHOTO_BYTES) return file.uri;

    sourceUri = file.uri;
    if (width > 64) width = Math.max(64, Math.floor(width * 0.75));
    else if (width > 1) width = Math.max(1, Math.floor(width / 2));
    else if (quality > 0.01) quality = Math.max(0.01, quality / 2);
    else throw new Error('Could not process this photo on this device.');
  }
}

export async function prepareMemberPhoto(uri: string, mimeType?: string) {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new Error('The selected photo is no longer available. Please choose it again.');
  const contentType = mimeType?.toLowerCase() || photoTypeFromUri(uri);
  if (info.size <= MAX_PHOTO_BYTES && contentType && DIRECT_UPLOAD_TYPES.has(contentType)) return { uri, contentType };
  return { uri: await compressMemberPhoto(uri), contentType: 'image/jpeg' };
}

export async function uploadCompressedMemberPhoto(uri: string, mimeType?: string) {
  const prepared = await prepareMemberPhoto(uri, mimeType);
  const response = await fetch(prepared.uri);
  const body = await response.arrayBuffer();
  const extension = prepared.contentType === 'image/png' ? 'png' : prepared.contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const { error } = await supabase.storage.from('member-photos').upload(path, body, {
    contentType: prepared.contentType,
    upsert: false,
  });
  if (error) throw error;
  return supabase.storage.from('member-photos').getPublicUrl(path).data.publicUrl;
}

export async function uploadMemberPhoto(uri: string) {
  return uploadCompressedMemberPhoto(uri);
}
