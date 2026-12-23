import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
async function verifySignature(raw: string, signature: string | null, secret: string) {
  if (!signature?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const expected = `sha256=${Array.from(digest, b => b.toString(16).padStart(2,'0')).join('')}`;
  return expected.length === signature.length && [...expected].every((c,i) => c === signature[i]);
}
Deno.serve(async (req) => {
  const verifyToken = Deno.env.get('WHATSAPP_WEBHOOK_VERIFY_TOKEN');
  if (req.method === 'GET') {
    const url = new URL(req.url);
    if (url.searchParams.get('hub.verify_token') === verifyToken && url.searchParams.get('hub.mode') === 'subscribe') return new Response(url.searchParams.get('hub.challenge') || '', { status: 200 });
    return json(403, { error: 'Webhook verification failed.' });
  }
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  const raw = await req.text();
  const secret = Deno.env.get('WHATSAPP_APP_SECRET');
  if (!secret || !await verifySignature(raw, req.headers.get('x-hub-signature-256'), secret)) return json(401, { error: 'Invalid webhook signature.' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const data = JSON.parse(raw);
  for (const entry of data.entry || []) for (const change of entry.changes || []) for (const status of change.value?.statuses || []) {
    const state = ['sent','delivered','read','failed'].includes(status.status) ? status.status : null;
    if (!state || !status.id) continue;
    const at = status.timestamp ? new Date(Number(status.timestamp) * 1000).toISOString() : new Date().toISOString();
    const update: Record<string, unknown> = { status: state, updated_at: at };
    if (state === 'delivered' || state === 'read') update.delivered_at = at;
    if (state === 'failed') { update.error_code = String(status.errors?.[0]?.code || 'DELIVERY_FAILED'); update.error_message = String(status.errors?.[0]?.title || 'Message delivery failed.').slice(0,500); }
    await admin.from('membership_card_messages').update(update).eq('provider_message_id', status.id);
  }
  return json(200, { ok: true });
});
