# TheArmyFitness

Expo Router + React Native gym manager backed directly by Supabase. Signed-in devices share one live member, plan, payment, attendance and settings database.

## Supabase setup

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor.
2. In Supabase Authentication, create the one admin email/password account. Keep public sign-ups disabled; install the same APK and use this admin login on each phone.
3. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from Project Settings → API. The anon key is designed for client apps; row-level security in the SQL schema limits data access to authenticated sessions.
4. Restart Expo after editing `.env`, then run `npm install` and `npm start`.

The SQL creates the five requested tables, indexes, updated-at trigger, RLS policies, member-photo Storage bucket, and Realtime publication. Existing records update over Realtime; all screens refresh when another signed-in phone changes records. On member save, photos up to 2 MB upload directly to Supabase Storage; larger photos are compressed first. The saved photo URL lets other signed-in phones display the image. Run the updated SQL again to enable expired-member upgrades with discounts and payment recording.

## WhatsApp membership cards (Cloud API)

The member profile generates a PNG card from the existing branded card design and uploads it to the private `membership-cards` bucket. The three profile actions (welcome, upgrade, renewal) each send that card and a personalized body together in one WhatsApp image-header template message. Existing members have no WhatsApp consent until staff records it in Edit Member. Send attempts and Meta delivery/read/failure callbacks are saved in `membership_card_messages`.

1. Run `supabase/migrations/202612150001_whatsapp_membership_cards.sql` in the existing Supabase SQL Editor. This is additive; it keeps your current member, plan, and payment rows.
2. In Meta WhatsApp Manager, create and get approval for three **image-header utility templates** named for welcome, upgrade, and renewal. Each template needs an image header and five body variables in this order: member name, membership ID, plan, start date, expiry date. Keep the copy for each template separately written for its purpose. The app sends only the approved template’s body with personalized values; the custom text previews in Settings do not override Meta-approved templates.
3. Set the Meta Cloud API values as Supabase Function secrets (never in `.env` or the app):

   ```text
   WHATSAPP_ACCESS_TOKEN
   WHATSAPP_PHONE_NUMBER_ID
   WHATSAPP_APP_SECRET
   WHATSAPP_WEBHOOK_VERIFY_TOKEN
   WHATSAPP_TEMPLATE_WELCOME
   WHATSAPP_TEMPLATE_UPGRADE
   WHATSAPP_TEMPLATE_RENEWAL
   WHATSAPP_TEMPLATE_LANGUAGE (optional; defaults to en_US)
   WHATSAPP_GRAPH_VERSION (optional; defaults to v27.0)
   ```

   Use **Supabase Dashboard → Edge Functions → Secrets** to add values, or the Supabase CLI `secrets set` command. Supabase provides the project URL and service-role secret to Edge Functions automatically.
4. Deploy both functions from this project using the Supabase CLI: `supabase functions deploy send-membership-card` and `supabase functions deploy whatsapp-webhook`. Set the Meta webhook callback URL to `https://<project-ref>.supabase.co/functions/v1/whatsapp-webhook`, subscribe to `messages`, and use the same verify token you stored in Supabase.
5. Run the Expo app, open a member profile, and check that the card says it is ready in secure storage. Record consent in Edit Member; then tap one of the three send buttons. Failed sends show the provider error and the same button becomes Retry.

The API token and app secret are read only by Edge Functions. The app requires an Expo development build with `react-native-view-shot` native support for PNG capture; do not use a production APK for this check. In WhatsApp, the 200 response means Meta accepted the send; the webhook updates the saved status to delivered, read, or failed later.

## Backup and restore

- **Full JSON:** reads all pages from all five tables, writes a timestamped versioned backup, and opens the native share sheet.
- **Restore:** choose a JSON backup, validate its tables and relationships, review the record counts, then upsert in batches. Plans restore before members so foreign keys are ready. After import, all app data is reloaded from Supabase.

Backups contain member and gym data, so store and share them carefully. Restore updates matching record IDs and leaves unrelated existing records in the database.

## Android APK

Run `npx eas-cli login`, then `npx eas-cli build --platform android --profile preview`. Configure the Supabase `.env` values in EAS build environment variables before creating a distributable build.
