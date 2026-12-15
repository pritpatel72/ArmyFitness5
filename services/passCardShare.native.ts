import { Platform, Share, TurboModuleRegistry } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { buildGymPassMessage } from '../components/members/MemberPassCard';
import { openWhatsAppMessage } from './whatsapp';
import type { SharePassCardInput, SharePassCardResult } from './passCardShare';

export type { SharePassCardInput, SharePassCardResult };

function formatWhatsAppDigits(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  return digits.length === 10 ? `91${digits}` : digits;
}

export async function shareGymPassCard({
  cardRef,
  member,
  gymName = 'The Army Fitness',
  whatsappType = 'whatsapp',
}: SharePassCardInput): Promise<SharePassCardResult> {
  const caption = buildGymPassMessage(member, gymName);
  const copiedCaption = await Clipboard.setStringAsync(caption).catch(() => false);

  if (!cardRef.current) {
    await openWhatsAppMessage(member.phone, caption);
    return { sharedImage: false, copiedCaption, caption };
  }

  const uri = await captureRef(cardRef as Parameters<typeof captureRef>[0], {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
  });

  // In EAS APK / dev builds, react-native-share sends image + caption directly to the member's WhatsApp.
  // In Expo Go, RNShare native module is absent, so we skip loading it and fall back cleanly below.
  if (Platform.OS === 'android' && TurboModuleRegistry.get('RNShare')) {
    try {
      const RNShare = require('react-native-share').default;
      const whatsAppNumber = formatWhatsAppDigits(member.phone);
      const social =
        whatsappType === 'business'
          ? RNShare.Social.WHATSAPPBUSINESS
          : RNShare.Social.WHATSAPP;

      await RNShare.shareSingle({
        social,
        ...(whatsAppNumber ? { whatsAppNumber } : {}),
        message: caption,
        url: uri,
        type: 'image/png',
        filename: `gym-pass-${member.memberCode || member.id.slice(0, 8)}`,
        useInternalStorage: true,
      });
      return { sharedImage: true, copiedCaption, caption };
    } catch (error) {
      const msg = String((error as { message?: string })?.message || '').toLowerCase();
      if (msg.includes('cancel') || msg.includes('dismiss')) {
        return { sharedImage: false, copiedCaption, caption };
      }
      // Fall back to system share sheet if WhatsApp/WhatsApp Business isn't installed
    }
  }

  if (Platform.OS === 'ios') {
    await Share.share({ url: uri, message: caption });
    return { sharedImage: true, copiedCaption, caption };
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      dialogTitle: `Share ${member.name}'s Gym Pass on WhatsApp`,
      UTI: 'public.png',
    });
    return { sharedImage: true, copiedCaption, caption };
  }

  await openWhatsAppMessage(member.phone, caption);
  return { sharedImage: false, copiedCaption, caption };
}
