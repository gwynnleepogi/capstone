-- Persistent RPT numbers for returned property slips.
-- Run this once in the Supabase SQL Editor.

begin;

alter table public.item_returns
  add column if not exists rpt_number text;

-- Backfill existing return records in date/creation order.
with numbered_returns as (
  select
    id,
    coalesce(return_date, created_at::date, current_date) as rpt_date,
    row_number() over (
      partition by coalesce(return_date, created_at::date, current_date)
      order by created_at asc nulls first, id asc
    ) as daily_number
  from public.item_returns
)
update public.item_returns as returns
set rpt_number =
  to_char(numbered_returns.rpt_date, 'YYYY-MM-DD') || '-' ||
  lpad(numbered_returns.daily_number::text, 6, '0')
from numbered_returns
where returns.id = numbered_returns.id
  and returns.rpt_number is null;

create table if not exists public.item_return_rpt_sequences (
  rpt_date date primary key,
  next_number bigint not null
);

insert into public.item_return_rpt_sequences (rpt_date, next_number)
select
  coalesce(return_date, created_at::date, current_date) as rpt_date,
  count(*) + 1 as next_number
from public.item_returns
group by coalesce(return_date, created_at::date, current_date)
on conflict (rpt_date) do update
set next_number = greatest(
  public.item_return_rpt_sequences.next_number,
  excluded.next_number
);

create unique index if not exists item_returns_rpt_number_unique
  on public.item_returns (rpt_number)
  where rpt_number is not null;

create or replace function public.assign_item_return_rpt_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rpt_date date;
  v_number bigint;
begin
  if new.rpt_number is not null and btrim(new.rpt_number) <> '' then
    return new;
  end if;

  v_rpt_date := coalesce(new.return_date, new.created_at::date, current_date);

  insert into public.item_return_rpt_sequences (rpt_date, next_number)
  values (v_rpt_date, 2)
  on conflict (rpt_date) do update
    set next_number = public.item_return_rpt_sequences.next_number + 1
  returning next_number - 1 into v_number;

  new.rpt_number :=
    to_char(v_rpt_date, 'YYYY-MM-DD') || '-' ||
    lpad(v_number::text, 6, '0');

  return new;
end;
$$;

drop trigger if exists item_returns_assign_rpt_number on public.item_returns;

create trigger item_returns_assign_rpt_number
before insert on public.item_returns
for each row
execute function public.assign_item_return_rpt_number();

commit;
