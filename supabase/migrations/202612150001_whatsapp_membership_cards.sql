-- Additive migration: preserves all existing members, plans and payment history.
alter table public.members add column if not exists whatsapp_consent boolean not null default false;
alter table public.members add column if not exists whatsapp_consent_at timestamptz;

create table if not exists public.membership_card_messages (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  message_type text not null check (message_type in ('welcome','upgrade','renewal')),
  status text not null default 'pending' check (status in ('pending','sent','delivered','read','failed')),
  card_storage_path text not null,
  provider_message_id text,
  sent_at timestamptz,
  delivered_at timestamptz,
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists membership_card_messages_member_created_idx
  on public.membership_card_messages(member_id, created_at desc);
create unique index if not exists membership_card_messages_provider_id_idx
  on public.membership_card_messages(provider_message_id) where provider_message_id is not null;
alter table public.membership_card_messages enable row level security;
drop policy if exists "admin membership message access" on public.membership_card_messages;
create policy "admin membership message access" on public.membership_card_messages
  for all to authenticated using (true) with check (true);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('membership-cards','membership-cards',false,5242880,array['image/png'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/png'];
drop policy if exists "admin membership card uploads" on storage.objects;
create policy "admin membership card uploads" on storage.objects
  for insert to authenticated with check(bucket_id='membership-cards');
drop policy if exists "admin membership card reads" on storage.objects;
create policy "admin membership card reads" on storage.objects
  for select to authenticated using(bucket_id='membership-cards');
drop policy if exists "admin membership card updates" on storage.objects;
create policy "admin membership card updates" on storage.objects
  for update to authenticated using(bucket_id='membership-cards') with check(bucket_id='membership-cards');
drop policy if exists "admin membership card deletes" on storage.objects;
create policy "admin membership card deletes" on storage.objects
  for delete to authenticated using(bucket_id='membership-cards');

-- The profile Upgrade action can renew expired members or upgrade an active plan.
create or replace function public.upgrade_member_membership(
  p_member_id uuid, p_plan_id uuid, p_start_date date, p_end_date date,
  p_discount numeric, p_paid_amount numeric
) returns void language plpgsql security invoker set search_path = public as $$
declare selected_plan public.membership_plans%rowtype;
begin
  select * into selected_plan from public.membership_plans where id=p_plan_id and is_active=true;
  if not found then raise exception 'Selected membership plan is not active.'; end if;
  if p_end_date<=p_start_date then raise exception 'Membership end date must be after the start date.'; end if;
  if p_discount<0 or p_discount>selected_plan.price then raise exception 'Discount must be from zero to the plan price.'; end if;
  if p_paid_amount<0 or p_paid_amount>selected_plan.price-p_discount then raise exception 'Paid amount must be from zero to the discounted plan price.'; end if;
  update public.members set plan_id=selected_plan.id,start_date=p_start_date,end_date=p_end_date,
    total_fee=selected_plan.price,discount=p_discount,paid_amount=p_paid_amount,
    remaining_balance=greatest(0,selected_plan.price-p_discount-p_paid_amount)
    where id=p_member_id;
  if not found then raise exception 'Member was not found.'; end if;
  if p_paid_amount>0 then
    insert into public.payments(member_id,amount,method,note)
      values(p_member_id,p_paid_amount,'cash','Membership upgrade or renewal payment');
  end if;
end; $$;
revoke all on function public.upgrade_member_membership(uuid,uuid,date,date,numeric,numeric) from public;
grant execute on function public.upgrade_member_membership(uuid,uuid,date,date,numeric,numeric) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.membership_card_messages;
exception when duplicate_object then null; end $$;
