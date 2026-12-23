import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'POST is required.' });
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return json(401, { error: 'Sign in again to send this message.' });
  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: { user }, error: authError } = await admin.auth.getUser(auth.slice('Bearer '.length));
  if (authError || !user) return json(401, { error: 'Your session expired. Sign in and retry.' });

  let body: { memberId?: string; messageId?: string; messageType?: string; cardPath?: string };
  try { body = await req.json(); } catch { return json(400, { error: 'Invalid request.' }); }
  const { memberId, messageId, messageType, cardPath } = body;
  if (!memberId || !messageId || !cardPath || !['welcome','upgrade','renewal'].includes(messageType || '')) return json(400, { error: 'Member, message type, and card are required.' });
  const kind = messageType as 'welcome'|'upgrade'|'renewal';
  const token = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
  const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');
  const graphVersion = Deno.env.get('WHATSAPP_GRAPH_VERSION') || 'v27.0';
  const template = Deno.env.get(`WHATSAPP_TEMPLATE_${kind.toUpperCase()}`);
  const language = Deno.env.get('WHATSAPP_TEMPLATE_LANGUAGE') || 'en_US';
  if (!token || !phoneId || !template) {
    await admin.from('membership_card_messages').update({ status: 'failed', error_code: 'SETUP_REQUIRED', error_message: 'Set the WhatsApp Cloud API token, phone number ID, and approved template names in Supabase Function secrets.' }).eq('id', messageId).eq('member_id', memberId);
    return json(503, { error: 'WhatsApp sending is not configured yet. Add the Cloud API secrets and approved templates in Supabase, then retry.' });
  }
  const { data: member, error: memberError } = await admin.from('members').select('id,full_name,mobile,member_code,plan_id,start_date,end_date,whatsapp_consent,whatsapp_consent_at,membership_plans(name)').eq('id', memberId).single();
  if (memberError || !member) return json(404, { error: 'Member not found.' });
  if (!member.whatsapp_consent || !member.whatsapp_consent_at) return json(403, { error: 'Record the member’s WhatsApp consent before sending.' });
  const expectedPrefix = `${memberId}/`;
  if (!cardPath.startsWith(expectedPrefix) || !cardPath.endsWith('.png')) return json(400, { error: 'Invalid membership card path.' });
  const { data: signed, error: signError } = await admin.storage.from('membership-cards').createSignedUrl(cardPath, 600);
  if (signError || !signed?.signedUrl) return json(400, { error: 'The membership card is missing. Reopen the profile to generate a new card.' });
  const digits = String(member.mobile).replace(/\D/g, '');
  const to = digits.length === 10 ? `91${digits}` : digits;
  if (to.length < 11 || to.length > 15) return json(400, { error: 'The member WhatsApp number must include a valid country code.' });
  const plan = (member as any).membership_plans?.name || 'Membership';
  const payload = {
    messaging_product: 'whatsapp', to, type: 'template',
    template: { name: template, language: { code: language }, components: [
      { type: 'header', parameters: [{ type: 'image', image: { link: signed.signedUrl } }] },
      { type: 'body', parameters: [
        { type: 'text', text: member.full_name }, { type: 'text', text: member.member_code },
        { type: 'text', text: plan }, { type: 'text', text: member.start_date }, { type: 'text', text: member.end_date },
      ] },
    ] },
  };
  const response = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerError = (result as any)?.error;
    const errorMessage = String(providerError?.message || 'WhatsApp rejected the message. Check template approval and number configuration.').slice(0, 500);
    await admin.from('membership_card_messages').update({ status: 'failed', error_code: String(providerError?.code || response.status), error_message: errorMessage }).eq('id', messageId).eq('member_id', memberId);
    return json(502, { error: errorMessage });
  }
  const providerId = (result as any)?.messages?.[0]?.id;
  await admin.from('membership_card_messages').update({ status: 'sent', provider_message_id: providerId || null, sent_at: new Date().toISOString(), error_code: null, error_message: null }).eq('id', messageId).eq('member_id', memberId);
  return json(200, { status: 'sent', providerMessageId: providerId || null });
});
