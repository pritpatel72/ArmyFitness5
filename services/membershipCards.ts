import { supabase } from './supabase';
import * as FileSystem from 'expo-file-system/legacy';

export type CardMessageType = 'welcome' | 'upgrade' | 'renewal';
export type CardMessage = { id: string; message_type: CardMessageType; status: 'pending'|'sent'|'delivered'|'read'|'failed'; sent_at: string|null; delivered_at: string|null; error_message: string|null; created_at: string };

function decodeBase64(value: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const encoded = value.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor(encoded.length * 3 / 4));
  let output = 0;
  let buffer = 0;
  let bits = 0;

  for (const character of encoded) {
    buffer = (buffer << 6) | alphabet.indexOf(character);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[output++] = (buffer >> bits) & 0xff;
    }
  }

  return bytes.subarray(0, output);
}

export async function uploadMembershipCard(memberId: string, pngUri: string) {
  const base64 = await FileSystem.readAsStringAsync(pngUri, { encoding: FileSystem.EncodingType.Base64 });
  const bytes = decodeBase64(base64);
  if (!bytes.byteLength) throw new Error('The generated membership card is empty. Reopen the member profile and retry.');
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error('Membership card image is over 5 MB. Reduce the member photo size and retry.');
  const path = `${memberId}/membership-card.png`;
  const { error } = await supabase.storage.from('membership-cards').upload(path, bytes, { contentType: 'image/png', upsert: true });
  if (error) throw error;
  return path;
}

export async function sendMembershipCard(memberId: string, messageType: CardMessageType, cardPath: string) {
  const { data: message, error: insertError } = await supabase.from('membership_card_messages').insert({ member_id: memberId, message_type: messageType, status: 'pending', card_storage_path: cardPath }).select('id').single();
  if (insertError) throw new Error(`Could not record the send attempt. Run the WhatsApp migration first. ${insertError.message}`);
  const { data, error } = await supabase.functions.invoke('send-membership-card', { body: { memberId, messageId: message.id, messageType, cardPath } });
  if (error || data?.error) {
    let responseMessage = '';
    const context = (error as any)?.context;
    const status = typeof context?.status === 'number' ? context.status : undefined;
    if (context && typeof context.clone === 'function' && typeof context.text === 'function') {
      try {
        const body = await context.clone().text();
        try {
          const parsed = JSON.parse(body);
          responseMessage = parsed?.error || parsed?.message || '';
        } catch {
          responseMessage = body.slice(0, 500);
        }
      } catch { /* use the SDK error below */ }
    }
    const fallback = error?.message || 'WhatsApp could not send this card.';
    const messageText = data?.error || responseMessage || (status ? `${fallback} (HTTP ${status})` : fallback);
    await supabase.from('membership_card_messages').update({ status: 'failed', error_message: messageText }).eq('id', message.id);
    throw new Error(messageText);
  }
  return message.id as string;
}
