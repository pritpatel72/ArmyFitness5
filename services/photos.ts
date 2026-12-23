import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

const MAX_PHOTO_BYTES = 500_000;

export type UploadedMemberPhoto = {
  url: string;
  localUri: string;
  bytes: number;
};

export async function compressMemberPhoto(uri: string) {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const landscape = original.width >= original.height;
  let sourceUri = uri;
  let dimension = Math.min(1200, Math.max(original.width, original.height));
  let quality = 0.82;

  while (true) {
    const resize = landscape ? { width: dimension } : { height: dimension };
    const image = await ImageManipulator.manipulate(sourceUri).resize(resize).renderAsync();
    const file = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG });
    const info = await FileSystem.getInfoAsync(file.uri);
    if (!info.exists || typeof info.size !== 'number') throw new Error('Could not read the compressed photo.');
    if (info.size <= MAX_PHOTO_BYTES) return { uri: file.uri, bytes: info.size };

    sourceUri = file.uri;
    if (dimension > 320) dimension = Math.max(320, Math.floor(dimension * 0.8));
    else if (quality > 0.2) quality = Math.max(0.2, quality - 0.1);
    else throw new Error('Could not compress this photo below 500 KB. Choose another photo and try again.');
  }
}

export async function uploadCompressedMemberPhoto(uri: string, _mimeType?: string): Promise<UploadedMemberPhoto> {
  const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
  const uploadPreset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim();
  if (!cloudName || !uploadPreset) {
    throw new Error('Cloudinary is not configured. Add the Cloud name and unsigned upload preset to the app environment.');
  }

  const compressed = await compressMemberPhoto(uri);
  const response = await FileSystem.uploadAsync(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    compressed.uri,
    {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'file',
      mimeType: 'image/jpeg',
      parameters: { upload_preset: uploadPreset },
    }
  );
  let result: { secure_url?: string; error?: { message?: string } };
  try {
    result = JSON.parse(response.body);
  } catch {
    throw new Error(`Cloudinary returned an invalid response (HTTP ${response.status}).`);
  }
  if (response.status < 200 || response.status >= 300 || !result.secure_url) {
    throw new Error(result.error?.message || `Cloudinary photo upload failed (HTTP ${response.status}).`);
  }

  return { url: result.secure_url, localUri: compressed.uri, bytes: compressed.bytes };
}

export async function uploadMemberPhoto(uri: string) {
  return uploadCompressedMemberPhoto(uri);
}
