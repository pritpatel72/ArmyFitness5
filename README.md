# TheArmyFitness

Expo Router + React Native gym manager backed directly by Supabase. Signed-in devices share one live member, plan, payment, attendance and settings database.

## Supabase setup

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL Editor.
2. In Supabase Authentication, create the one admin email/password account. Keep public sign-ups disabled; install the same APK and use this admin login on each phone.
3. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from Project Settings → API. The anon key is designed for client apps; row-level security in the SQL schema limits data access to authenticated sessions.
4. Restart Expo after editing `.env`, then run `npm install` and `npm start`.

The SQL creates the five requested tables, indexes, updated-at trigger, RLS policies, member-photo Storage bucket, and Realtime publication. Existing records update over Realtime; all screens refresh when another signed-in phone changes records. On member save, photos up to 2 MB upload directly to Supabase Storage; larger photos are compressed first. The saved photo URL lets other signed-in phones display the image. Run the updated SQL again to enable expired-member upgrades with discounts and payment recording.

## Backup and restore

- **Full JSON:** reads all pages from all five tables, writes a timestamped versioned backup, and opens the native share sheet.
- **Restore:** choose a JSON backup, validate its tables and relationships, review the record counts, then upsert in batches. Plans restore before members so foreign keys are ready. After import, all app data is reloaded from Supabase.

Backups contain member and gym data, so store and share them carefully. Restore updates matching record IDs and leaves unrelated existing records in the database.

## Android APK

Run `npx eas-cli login`, then `npx eas-cli build --platform android --profile preview`. Configure the Supabase `.env` values in EAS build environment variables before creating a distributable build.
