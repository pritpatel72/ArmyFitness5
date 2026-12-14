-- Run this in Supabase SQL Editor. Create the single admin in Authentication > Users.
create extension if not exists pgcrypto;

create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  duration_days integer not null check (duration_days > 0),
  price numeric(12,2) not null default 0 check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  member_code text not null unique,
  full_name text not null,
  mobile text not null,
  photo_url text,
  plan_id uuid references public.membership_plans(id) on delete set null,
  start_date date not null,
  end_date date not null,
  total_fee numeric(12,2) not null default 0 check (total_fee >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  remaining_balance numeric(12,2) not null default 0 check (remaining_balance >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'cash',
  note text not null default '',
  paid_at timestamptz not null default now()
);
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  checked_in_at timestamptz not null default now()
);
create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  gym_name text not null default 'The Army Fitness',
  whatsapp_template text not null default 'Hello {name}, your membership will expire on {expiry_date}. Your balance is {balance}.',
  welcome_template text not null default 'Hi {name}, welcome to The Army Fitness! Your {plan} membership is active from {start_date} to {expiry_date}. We are excited to support your fitness journey. See you at the gym!',
  upgrade_template text not null default 'Hi {name}, your membership has been upgraded to {plan}! Your new membership is valid through {expiry_date}. We look forward to helping you reach your fitness goals. Thank you, The Army Fitness.',
  whatsapp_type text not null default 'whatsapp' check (whatsapp_type in ('whatsapp','business')),
  expiry_threshold_days integer not null default 7 check (expiry_threshold_days >= 0),
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
-- Safe additive migration for existing installations.
alter table public.app_settings add column if not exists welcome_template text not null default 'Hi {name}, welcome to The Army Fitness! Your {plan} membership is active from {start_date} to {expiry_date}. We are excited to support your fitness journey. See you at the gym!';
alter table public.app_settings add column if not exists upgrade_template text not null default 'Hi {name}, your membership has been upgraded to {plan}! Your new membership is valid through {expiry_date}. We look forward to helping you reach your fitness goals. Thank you, The Army Fitness.';
insert into public.membership_plans (id,name,duration_days,price) values
  ('00000000-0000-0000-0000-000000000101','Monthly Plan',30,2500),
  ('00000000-0000-0000-0000-000000000102','3-Month Plan',90,6000),
  ('00000000-0000-0000-0000-000000000103','6-Month Gold',180,12000),
  ('00000000-0000-0000-0000-000000000104','12-Month Plan',365,18000)
on conflict (id) do nothing;
insert into public.app_settings (id,gym_name) values ('00000000-0000-0000-0000-000000000001','The Army Fitness')
on conflict (id) do nothing;

create index if not exists members_name_idx on public.members using gin (to_tsvector('simple', full_name));
create index if not exists members_mobile_idx on public.members (mobile);
create index if not exists members_end_date_idx on public.members (end_date);
create index if not exists members_plan_id_idx on public.members (plan_id);
create index if not exists payments_member_paid_idx on public.payments (member_id, paid_at desc);
create index if not exists payments_paid_at_idx on public.payments (paid_at desc);
create index if not exists attendance_member_checkin_idx on public.attendance (member_id, checked_in_at desc);
create index if not exists attendance_checkin_idx on public.attendance (checked_in_at desc);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists members_touch_updated_at on public.members;
create trigger members_touch_updated_at before update on public.members for each row execute function public.touch_updated_at();

alter table public.members enable row level security;
alter table public.membership_plans enable row level security;
alter table public.payments enable row level security;
alter table public.attendance enable row level security;
alter table public.app_settings enable row level security;
do $$ declare t text; begin
  foreach t in array array['members','membership_plans','payments','attendance','app_settings'] loop
    execute format('drop policy if exists "admin access" on public.%I', t);
    execute format('create policy "admin access" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-photos', 'member-photos', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152;
drop policy if exists "admin photo uploads" on storage.objects;
create policy "admin photo uploads" on storage.objects for insert to authenticated with check (bucket_id = 'member-photos');
drop policy if exists "admin photo updates" on storage.objects;
create policy "admin photo updates" on storage.objects for update to authenticated using (bucket_id = 'member-photos') with check (bucket_id = 'member-photos');
drop policy if exists "admin photo deletes" on storage.objects;
create policy "admin photo deletes" on storage.objects for delete to authenticated using (bucket_id = 'member-photos');
drop policy if exists "public member photo viewing" on storage.objects;
create policy "public member photo viewing" on storage.objects for select to public using (bucket_id = 'member-photos');

drop function if exists public.upgrade_member_membership(uuid, uuid, date, date, numeric, text);
create or replace function public.upgrade_member_membership(
  p_member_id uuid,
  p_plan_id uuid,
  p_start_date date,
  p_end_date date,
  p_discount numeric,
  p_paid_amount numeric
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare selected_plan public.membership_plans%rowtype;
begin
  select * into selected_plan from public.membership_plans where id = p_plan_id and is_active = true;
  if not found then raise exception 'Selected membership plan is not active.'; end if;
  if p_end_date <= p_start_date then raise exception 'Membership end date must be after the start date.'; end if;
  if p_discount < 0 or p_discount > selected_plan.price then raise exception 'Discount must be from zero to the plan price.'; end if;
  if p_paid_amount < 0 or p_paid_amount > selected_plan.price - p_discount then raise exception 'Paid amount must be from zero to the discounted plan price.'; end if;
  perform 1 from public.members where id = p_member_id and end_date < p_start_date;
  if not found then raise exception 'Only expired memberships can be upgraded.'; end if;

  update public.members set
    plan_id = selected_plan.id,
    start_date = p_start_date,
    end_date = p_end_date,
    total_fee = selected_plan.price,
    discount = p_discount,
    paid_amount = p_paid_amount,
    remaining_balance = greatest(0, selected_plan.price - p_discount - p_paid_amount)
  where id = p_member_id;
  if not found then raise exception 'Member was not found.'; end if;

  if p_paid_amount > 0 then
    insert into public.payments (member_id, amount, method, note)
    values (p_member_id, p_paid_amount, 'cash', 'Membership upgrade payment');
  end if;
end;
$$;
revoke all on function public.upgrade_member_membership(uuid, uuid, date, date, numeric, numeric) from public;
grant execute on function public.upgrade_member_membership(uuid, uuid, date, date, numeric, numeric) to authenticated;

-- Realtime publication allows inserts/updates/deletes from other signed-in phones to refresh live.
do $$ begin
  alter publication supabase_realtime add table public.members;
  alter publication supabase_realtime add table public.membership_plans;
  alter publication supabase_realtime add table public.payments;
  alter publication supabase_realtime add table public.attendance;
  alter publication supabase_realtime add table public.app_settings;
exception when duplicate_object then null; end $$;
