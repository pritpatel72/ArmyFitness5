with numbered_members as (
  select id, (99 + row_number() over (order by member_number, id))::bigint as new_member_number
  from public.members
)
update public.members as member
set member_number = numbered_members.new_member_number
from numbered_members
where member.id = numbered_members.id;

select setval(
  pg_get_serial_sequence('public.members', 'member_number'),
  greatest(coalesce((select max(member_number) from public.members), 99), 99),
  true
);
