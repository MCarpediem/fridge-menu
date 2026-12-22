-- Run in the same Supabase project as cup-ledger if desired.
-- All object names are specific to shiwei; this does not modify ledger_snapshots.
create table if not exists public.shiwei_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  data_epoch bigint not null default 0 check (data_epoch >= 0),
  last_request_id uuid,
  updated_at timestamptz not null default now(),
  constraint shiwei_payload_size check (octet_length(payload::text) <= 10485760),
  constraint shiwei_payload_app check (payload ->> 'applicationId' = 'fridge-menu'),
  constraint shiwei_payload_version check (payload ->> 'formatVersion' in ('1','2'))
);
alter table public.shiwei_snapshots enable row level security;
drop policy if exists "shiwei_owner_read" on public.shiwei_snapshots;
create policy "shiwei_owner_read" on public.shiwei_snapshots
  for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.shiwei_snapshots from anon, authenticated;
grant select on public.shiwei_snapshots to authenticated;

-- Business data can only be replaced by its owner and with the exact revision.
-- No browser user_id parameter is trusted. NULL return means version conflict.
create or replace function public.save_shiwei_snapshot(
  p_payload jsonb,
  p_expected_revision bigint,
  p_data_epoch bigint,
  p_request_id uuid
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
declare saved bigint;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_payload is null or p_payload ->> 'applicationId' is distinct from 'fridge-menu'
     or coalesce(p_payload ->> 'formatVersion','') not in ('1','2') or p_expected_revision < 0 or p_expected_revision is null
     or p_data_epoch < 0 or p_data_epoch is null or p_request_id is null
     or octet_length(p_payload::text) > 10485760
  then raise exception 'Invalid shiwei payload'; end if;
  if p_expected_revision = 0 then
    insert into public.shiwei_snapshots(user_id,payload,revision,data_epoch,last_request_id)
    values(owner_id,p_payload,1,p_data_epoch,p_request_id)
    on conflict(user_id) do nothing returning revision into saved;
    if saved is not null then return saved; end if;
  end if;
  select revision into saved from public.shiwei_snapshots
   where user_id=owner_id and last_request_id=p_request_id;
  if saved is not null then return saved; end if;
  update public.shiwei_snapshots
  set payload=p_payload, revision=revision+1,data_epoch=p_data_epoch,
      last_request_id=p_request_id,updated_at=clock_timestamp()
  where user_id=owner_id and revision=p_expected_revision
  returning revision into saved;
  return saved;
end;
$$;
revoke all on function public.save_shiwei_snapshot(jsonb,bigint,bigint,uuid) from public,anon;
grant execute on function public.save_shiwei_snapshot(jsonb,bigint,bigint,uuid) to authenticated;
