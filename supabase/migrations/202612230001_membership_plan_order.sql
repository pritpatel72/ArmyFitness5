alter table public.membership_plans add column if not exists sort_order integer;

with ranked as (
  select id, (row_number() over (order by duration_days, created_at, id) - 1)::integer as position
  from public.membership_plans
)
update public.membership_plans as plans
set sort_order = ranked.position
from ranked
where plans.id = ranked.id and plans.sort_order is null;

alter table public.membership_plans alter column sort_order set default 0;
alter table public.membership_plans alter column sort_order set not null;
