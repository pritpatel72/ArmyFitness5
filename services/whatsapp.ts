import { Linking } from 'react-native';

export async function openWhatsAppMessage(phone: string, message: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) {
    throw new Error('Add a valid WhatsApp number for this member.');
  }
  const number = digits.length === 10 ? `91${digits}` : digits;
  await Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(message)}`);
}
