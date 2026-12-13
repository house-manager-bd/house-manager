-- H6: the building notice board and emergency alerts (House Manage, Part 2;
-- plan section 1.11).
-- 1. The landlord side of a building (its owner, its caretakers and whoever
--    added it: the same people as managed_listing_ids) posts notices to the
--    building's active tenants, to all of them or to chosen units:
--      general     a title and a text
--      water_off   the water will be off from one time to another
--      power_off   the power will be off (the same)
--      gas_off     the gas will be off (the same)
--    The tenants it reached are written down with the notice (recipients),
--    so the landlord side sees who has read it and who has not.
-- 2. A rent change notice goes to one tenancy and changes its rent from a
--    month on in the same step (H4's rent changes), so the notice and the
--    Bills and dues card always agree. When the H5 agreement has a notice
--    period for rent increases, the notice must give at least that many days.
-- 3. Any member of a building (its landlord side and its active tenants) can
--    send an emergency alert: fire, gas leak, electrical, flooding, break-in,
--    medical, lift stuck or other. Everyone in the building at that moment is
--    told at once, in the app and by email, even members who turned emails
--    off (the only type that does). Each of them can mark themselves safe,
--    and everyone sees the list. The sender or the landlord side closes it
--    (all clear or false alarm), and everyone is told again. An alert nobody
--    closed counts as closed after 24 hours.
-- Notifications never carry the typed title, text, place or note (F9).
--
-- Part 2 rules (PROJECT_STATUS.md): this migration only adds (five tables,
-- two notification types, new functions), and it leaves the live site's code
-- on main working when it runs on dev before H6 is merged. Two existing
-- objects change: the notification type check gains the two types, and
-- claim_notification_emails is replaced with the same arguments and result,
-- the only difference being that emergency alerts are not skipped for
-- members who turned emails off. The new tables go with their building,
-- tenancy or member (on delete cascade), so main's clean-up query (Query B in
-- docs/testing/demo-setup.md) still works. The whole file is safe to run
-- twice.

-- 1. Notices ------------------------------------------------------------------------------

create table if not exists public.building_notices (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings (id) on delete cascade,
  kind text not null,
  -- general only: a title of 3 to 100 and a text of 10 to 2000 characters.
  title text,
  -- general: the text; the other kinds: an optional note (2 to 1000).
  body text,
  -- water_off, power_off, gas_off: when.
  starts_at timestamptz,
  ends_at timestamptz,
  -- building: every active tenant; units: the chosen units' tenants (building_notice_units);
  -- tenancy: one tenancy (rent_change).
  audience text not null,
  -- rent_change: the tenancy, the month the new rent starts, the new and the
  -- old rent, and the agreement's notice period at that moment (H5, may be null).
  tenancy_id uuid references public.tenancies (id) on delete cascade,
  from_month date,
  new_rent integer,
  old_rent integer,
  notice_days_agreed smallint,
  posted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Taken down by the landlord side (not rent changes).
  removed_at timestamptz,
  removed_by uuid references public.profiles (id) on delete set null
);

alter table public.building_notices drop constraint if exists building_notices_kind_check;
alter table public.building_notices add constraint building_notices_kind_check check (
  kind in ('general', 'water_off', 'power_off', 'gas_off', 'rent_change')
  and audience in ('building', 'units', 'tenancy')
  and (title is null or char_length(title) between 3 and 100)
  and (body is null or char_length(body) between 2 and 2000)
  and (removed_by is null or removed_at is not null)
  and (
    (kind = 'general' and title is not null and body is not null and char_length(body) >= 10
      and starts_at is null and ends_at is null and audience in ('building', 'units'))
    or (kind in ('water_off', 'power_off', 'gas_off') and title is null
      and (body is null or char_length(body) <= 1000)
      and starts_at is not null and ends_at > starts_at and audience in ('building', 'units'))
    or (kind = 'rent_change' and title is null and (body is null or char_length(body) <= 1000)
      and starts_at is null and ends_at is null and audience = 'tenancy' and tenancy_id is not null
      and from_month is not null and extract(day from from_month) = 1
      and new_rent between 500 and 10000000 and old_rent between 500 and 10000000
      and (notice_days_agreed is null or notice_days_agreed between 1 and 365)
      and removed_at is null)
  )
  and (kind = 'rent_change' or (tenancy_id is null and from_month is null and new_rent is null
    and old_rent is null and notice_days_agreed is null))
);

comment on table public.building_notices is
  'H6: notices to a building''s tenants. Written only by post_building_notice, post_rent_notice and remove_building_notice.';

create index if not exists building_notices_building_idx on public.building_notices (building_id, created_at desc);
create index if not exists building_notices_tenancy_idx on public.building_notices (tenancy_id);
create index if not exists building_notices_posted_by_idx on public.building_notices (posted_by);
create index if not exists building_notices_removed_by_idx on public.building_notices (removed_by);

-- The chosen units of a notice for some units only.
create table if not exists public.building_notice_units (
  notice_id uuid not null references public.building_notices (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete cascade,
  primary key (notice_id, unit_id)
);

create index if not exists building_notice_units_unit_idx on public.building_notice_units (unit_id);

-- The tenants a notice reached, and when each one read it.
create table if not exists public.building_notice_recipients (
  notice_id uuid not null references public.building_notices (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  tenancy_id uuid not null references public.tenancies (id) on delete cascade,
  read_at timestamptz,
  primary key (notice_id, user_id)
);

create index if not exists building_notice_recipients_user_idx on public.building_notice_recipients (user_id);
create index if not exists building_notice_recipients_tenancy_idx on public.building_notice_recipients (tenancy_id);

-- 2. Emergency alerts -----------------------------------------------------------------------

create table if not exists public.building_alerts (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references public.buildings (id) on delete cascade,
  kind text not null,
  -- Where in the building (optional, 2 to 100) and a note (optional, 2 to 300).
  place text,
  note text,
  raised_by uuid references public.profiles (id) on delete set null,
  -- The sender's unit when they are a tenant there.
  raised_unit_id uuid references public.units (id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete set null,
  close_kind text,
  close_note text
);

alter table public.building_alerts drop constraint if exists building_alerts_kind_check;
alter table public.building_alerts add constraint building_alerts_kind_check check (
  kind in ('fire', 'gas_leak', 'electrical', 'flooding', 'break_in', 'medical', 'lift_stuck', 'other')
  and (place is null or char_length(place) between 2 and 100)
  and (note is null or char_length(note) between 2 and 300)
  and (close_kind is null or close_kind in ('all_clear', 'false_alarm'))
  and ((closed_at is null) = (close_kind is null))
  and (closed_by is null or closed_at is not null)
  and (close_note is null or (closed_at is not null and char_length(close_note) between 2 and 300))
);

comment on table public.building_alerts is
  'H6: emergency alerts in a building. Written only by raise_building_alert and close_building_alert.';

create index if not exists building_alerts_building_idx on public.building_alerts (building_id, created_at desc);
create index if not exists building_alerts_raised_by_idx on public.building_alerts (raised_by);
create index if not exists building_alerts_raised_unit_idx on public.building_alerts (raised_unit_id);
create index if not exists building_alerts_closed_by_idx on public.building_alerts (closed_by);

-- Everyone in the building when the alert was sent, and who marked themselves safe.
create table if not exists public.building_alert_members (
  alert_id uuid not null references public.building_alerts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  side text not null check (side in ('landlord', 'tenant')),
  -- Tenants: the tenancy (for the unit).
  tenancy_id uuid references public.tenancies (id) on delete cascade,
  safe_at timestamptz,
  primary key (alert_id, user_id),
  check ((side = 'tenant') = (tenancy_id is not null))
);

create index if not exists building_alert_members_user_idx on public.building_alert_members (user_id);
create index if not exists building_alert_members_tenancy_idx on public.building_alert_members (tenancy_id);

-- 3. Who sees what --------------------------------------------------------------------------

-- The buildings the caller owns, manages or added (the landlord side, as in
-- managed_listing_ids and managed_rent_buildings).
create or replace function public.managed_building_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.building_id from public.building_managers m where m.user_id = (select auth.uid())
  union
  select b.id from public.buildings b where b.created_by = (select auth.uid());
$$;

revoke execute on function public.managed_building_ids() from public, anon;
grant execute on function public.managed_building_ids() to authenticated;

-- Notices that reached the caller.
create or replace function public.my_notice_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.notice_id from public.building_notice_recipients r where r.user_id = (select auth.uid());
$$;

revoke execute on function public.my_notice_ids() from public, anon;
grant execute on function public.my_notice_ids() to authenticated;

-- Alerts the caller was told about (or sent).
create or replace function public.my_alert_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.alert_id from public.building_alert_members m where m.user_id = (select auth.uid());
$$;

revoke execute on function public.my_alert_ids() from public, anon;
grant execute on function public.my_alert_ids() to authenticated;

alter table public.building_notices enable row level security;
alter table public.building_notice_units enable row level security;
alter table public.building_notice_recipients enable row level security;
alter table public.building_alerts enable row level security;
alter table public.building_alert_members enable row level security;

drop policy if exists "the landlord side and the recipients read notices" on public.building_notices;
create policy "the landlord side and the recipients read notices"
  on public.building_notices for select to authenticated
  using (building_id in (select public.managed_building_ids()) or id in (select public.my_notice_ids()));

drop policy if exists "the landlord side reads a notice's units" on public.building_notice_units;
create policy "the landlord side reads a notice's units"
  on public.building_notice_units for select to authenticated
  using (notice_id in (
    select n.id from public.building_notices n where n.building_id in (select public.managed_building_ids())
  ));

drop policy if exists "recipients and the landlord side read who a notice reached" on public.building_notice_recipients;
create policy "recipients and the landlord side read who a notice reached"
  on public.building_notice_recipients for select to authenticated
  using (user_id = (select auth.uid()) or notice_id in (
    select n.id from public.building_notices n where n.building_id in (select public.managed_building_ids())
  ));

drop policy if exists "the building's members read its alerts" on public.building_alerts;
create policy "the building's members read its alerts"
  on public.building_alerts for select to authenticated
  using (building_id in (select public.managed_building_ids()) or id in (select public.my_alert_ids()));

drop policy if exists "an alert's members read its list" on public.building_alert_members;
create policy "an alert's members read its list"
  on public.building_alert_members for select to authenticated
  using (alert_id in (select public.my_alert_ids()) or alert_id in (
    select a.id from public.building_alerts a where a.building_id in (select public.managed_building_ids())
  ));

revoke all on public.building_notices, public.building_notice_units, public.building_notice_recipients,
  public.building_alerts, public.building_alert_members from anon;
revoke insert, update, delete on public.building_notices, public.building_notice_units,
  public.building_notice_recipients, public.building_alerts, public.building_alert_members from authenticated;
grant select on public.building_notices, public.building_notice_units, public.building_notice_recipients,
  public.building_alerts, public.building_alert_members to authenticated;

-- 4. New notification types -------------------------------------------------------------
--   building_notice  the tenants a notice reached
--     data: title (the building's name), building_id, notice_id, notice_kind, member_name
--     (who posted it); water_off, power_off, gas_off: starts_at, ends_at; rent_change:
--     unit_label, rent (the new rent), month (from), tenancy_id.
--   building_alert   everyone in the building but the sender (or the one who closed it)
--     data: title, building_id, alert_id, alert_kind, member_name, unit_label (the
--     sender's unit when a tenant), state (raised or closed), close_kind.

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in (
    'request_new', 'request_shortlisted', 'request_declined',
    'offer_received', 'offer_taken_back', 'offer_accepted', 'offer_turned_down', 'offer_expired',
    'ad_approved', 'ad_rejected', 'ad_hidden', 'ad_restored',
    'ad_expiring', 'ad_expired', 'request_expired',
    'caretaker_invited', 'caretaker_joined', 'caretaker_declined', 'caretaker_removed', 'caretaker_left',
    'viewing_booked', 'viewing_cancelled', 'viewing_reminder', 'viewing_slots_added',
    'tenancy_ended',
    'rent_received', 'rent_receipt_voided',
    'maintenance_new', 'maintenance_updated',
    'rent_dues_changed', 'rent_due_reminder',
    'tenancy_papers',
    'building_notice', 'building_alert'
  )
);

-- 5. Helpers (internal) ---------------------------------------------------------------------

-- Text without spaces or line breaks at either end; null when nothing is left.
create or replace function public.board_text(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(coalesce(p, ''), '^\s+|\s+$', '', 'g'), '');
$$;

revoke execute on function public.board_text(text) from public, anon, authenticated;

-- The caller's side in a building: landlord (owns, manages or added it),
-- tenant (holds an active tenancy in it), or null.
create or replace function public.building_side(p_building_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_building_id in (select public.managed_building_ids()) then 'landlord'
    when exists (
      select 1 from public.tenancies t
      join public.units u on u.id = t.unit_id
      where u.building_id = p_building_id and t.tenant_id = (select auth.uid()) and t.status = 'active'
    ) then 'tenant'
  end;
$$;

revoke execute on function public.building_side(uuid) from public, anon, authenticated;

-- An alert's state: open, all_clear, false_alarm, or timed_out (nobody
-- closed it within 24 hours).
create or replace function public.alert_state(p_closed_at timestamptz, p_close_kind text, p_created_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_closed_at is not null then p_close_kind
    when p_created_at <= now() - interval '24 hours' then 'timed_out'
    else 'open'
  end;
$$;

revoke execute on function public.alert_state(timestamptz, text, timestamptz) from public, anon, authenticated;

-- 6. Posting a notice -----------------------------------------------------------------------
-- The landlord side of the building, not while suspended. A general notice
-- needs a title and a text; a water, power or gas notice needs its times
-- (from at most 12 hours ago to at most 60 days ahead, over at most 3 days,
-- not over yet) and may have a note. No units: every active tenant of the
-- building; units: the active tenants of those units. At least one tenant
-- must be reached. 20 notices per building in 24 hours. Every tenant reached
-- is told (building_notice). Returns the notice's id.

create or replace function public.post_building_notice(
  p_building_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_unit_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_title text := public.board_text(p_title);
  v_body text := public.board_text(p_body);
  v_units uuid[];
  v_audience text;
  v_id uuid;
  v_name text;
  v_poster text;
  v_count integer;
  r record;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();
  if p_building_id is null or p_building_id not in (select public.managed_building_ids()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- One poster at a time per building, so the daily limit holds.
  select b.name into v_name from public.buildings b where b.id = p_building_id for update;

  if p_kind is null or p_kind not in ('general', 'water_off', 'power_off', 'gas_off') then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  if p_kind = 'general' then
    if v_title is null or v_body is null then
      raise exception 'notice_text_required' using errcode = '22023';
    end if;
    if char_length(v_title) not between 3 and 100 or char_length(v_body) not between 10 and 2000
      or p_starts_at is not null or p_ends_at is not null then
      raise exception 'invalid_values' using errcode = '22023';
    end if;
  else
    v_title := null;
    if v_body is not null and char_length(v_body) not between 2 and 1000 then
      raise exception 'invalid_values' using errcode = '22023';
    end if;
    if p_starts_at is null or p_ends_at is null
      or p_ends_at <= p_starts_at
      or p_ends_at > p_starts_at + interval '3 days'
      or p_ends_at <= now()
      or p_starts_at < now() - interval '12 hours'
      or p_starts_at > now() + interval '60 days'
    then
      raise exception 'notice_time_invalid' using errcode = '22023';
    end if;
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_units from unnest(coalesce(p_unit_ids, '{}'::uuid[])) as x;
  if cardinality(v_units) > 300 or exists (
    select 1 from unnest(v_units) as x
    where not exists (select 1 from public.units u where u.id = x and u.building_id = p_building_id)
  ) then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  v_audience := case when cardinality(v_units) = 0 then 'building' else 'units' end;

  select count(*) into v_count from public.building_notices n
  where n.building_id = p_building_id and n.created_at > now() - interval '24 hours';
  if v_count >= 20 then
    raise exception 'notice_limit' using errcode = 'P0001';
  end if;

  insert into public.building_notices (building_id, kind, title, body, starts_at, ends_at, audience, posted_by)
  values (
    p_building_id, p_kind, v_title, v_body,
    case when p_kind = 'general' then null else p_starts_at end,
    case when p_kind = 'general' then null else p_ends_at end,
    v_audience, v_uid
  )
  returning id into v_id;

  insert into public.building_notice_units (notice_id, unit_id)
  select v_id, x from unnest(v_units) as x;

  -- One row per tenant (a tenant with two tenancies here is reached once).
  insert into public.building_notice_recipients (notice_id, user_id, tenancy_id)
  select distinct on (t.tenant_id) v_id, t.tenant_id, t.id
  from public.tenancies t
  join public.units u on u.id = t.unit_id
  where u.building_id = p_building_id
    and t.status = 'active'
    and t.tenant_id <> v_uid
    and (v_audience = 'building' or u.id = any (v_units))
  order by t.tenant_id, t.start_date, t.id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'notice_no_tenants' using errcode = 'P0001';
  end if;

  select p.full_name into v_poster from public.profiles p where p.id = v_uid;
  for r in select x.user_id from public.building_notice_recipients x where x.notice_id = v_id loop
    perform public.add_notification(
      r.user_id, 'building_notice', null, null,
      jsonb_strip_nulls(jsonb_build_object(
        'title', v_name,
        'building_id', p_building_id,
        'notice_id', v_id,
        'notice_kind', p_kind,
        'member_name', v_poster,
        'starts_at', case when p_kind = 'general' then null else p_starts_at end,
        'ends_at', case when p_kind = 'general' then null else p_ends_at end
      ))
    );
  end loop;
  return v_id;
end;
$$;

revoke execute on function public.post_building_notice(uuid, text, text, text, timestamptz, timestamptz, uuid[]) from public, anon;
grant execute on function public.post_building_notice(uuid, text, text, text, timestamptz, timestamptz, uuid[]) to authenticated;

-- 7. A rent change notice ---------------------------------------------------------------------
-- The tenancy's landlord side (rent_tenancy_side), active tenancies only, not
-- while suspended. The new rent starts on the 1st of a coming month (next
-- month up to 12 months ahead, never the first month), so the notice always
-- comes before it. The same rules as H4's set_rent_change: no month with rent
-- paid (nor any month after it), and the rent must change; setting the rent
-- the month before had removes an earlier change. When the H5 agreement has a
-- notice period for rent increases, the days from today to the new rent's
-- first day must be at least that many. The rent change is saved and the
-- notice posted in one step; the tenant is told once (building_notice, not
-- H4's rent_dues_changed). Returns the notice's id.

create or replace function public.post_rent_notice(
  p_tenancy_id uuid,
  p_from_month date,
  p_monthly_rent integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_current date := date_trunc('month', (now() at time zone 'Asia/Dhaka')::date::timestamp)::date;
  v_first date;
  v_before integer;
  v_old integer;
  v_agreed smallint;
  v_note text := public.board_text(p_note);
  v_building uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();
  if public.rent_tenancy_side(p_tenancy_id) is distinct from 'landlord' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select * into v_t from public.tenancies where id = p_tenancy_id for update;
  if v_t.status <> 'active' then
    raise exception 'tenancy_changed' using errcode = 'P0001';
  end if;
  v_first := date_trunc('month', v_t.start_date::timestamp)::date;
  if p_from_month is null
    or extract(day from p_from_month) <> 1
    or p_from_month <= v_first
    or p_from_month <= v_current
    or p_from_month > (v_current + interval '12 months')::date
  then
    raise exception 'month_invalid' using errcode = '22023';
  end if;
  if p_monthly_rent is null or p_monthly_rent < 500 or p_monthly_rent > 10000000 then
    raise exception 'rent_invalid' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) not between 2 and 1000 then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.rent_payments p
    where p.tenancy_id = v_t.id and p.kind = 'rent' and p.voided_at is null and p.for_month >= p_from_month
  ) then
    raise exception 'rent_change_paid' using errcode = 'P0001';
  end if;

  v_before := public.rent_for_month(v_t.id, (p_from_month - interval '1 month')::date);
  select c.monthly_rent into v_old from public.rent_changes c
  where c.tenancy_id = v_t.id and c.from_month = p_from_month;
  if p_monthly_rent = coalesce(v_old, v_before) then
    raise exception 'rent_unchanged' using errcode = 'P0001';
  end if;

  select a.rent_notice_days into v_agreed from public.tenancy_agreements a where a.tenancy_id = v_t.id;
  if v_agreed is not null and (p_from_month - v_today) < v_agreed then
    raise exception 'notice_too_short' using errcode = 'P0001';
  end if;

  -- H4's rent change, as set_rent_change saves it.
  if p_monthly_rent = v_before then
    delete from public.rent_changes where tenancy_id = v_t.id and from_month = p_from_month;
  else
    insert into public.rent_changes (tenancy_id, from_month, monthly_rent, created_by)
    values (v_t.id, p_from_month, p_monthly_rent, v_uid)
    on conflict (tenancy_id, from_month) do update
      set monthly_rent = excluded.monthly_rent, created_by = excluded.created_by, created_at = now();
  end if;

  select u.building_id into v_building from public.units u where u.id = v_t.unit_id;
  insert into public.building_notices (
    building_id, kind, body, audience, tenancy_id, from_month, new_rent, old_rent, notice_days_agreed, posted_by
  ) values (
    v_building, 'rent_change', v_note, 'tenancy', v_t.id, p_from_month, p_monthly_rent,
    coalesce(v_old, v_before), v_agreed, v_uid
  )
  returning id into v_id;

  if v_t.tenant_id is distinct from v_uid then
    insert into public.building_notice_recipients (notice_id, user_id, tenancy_id)
    values (v_id, v_t.tenant_id, v_t.id);
    perform public.add_notification(
      v_t.tenant_id, 'building_notice', null, null,
      public.rent_notice_data(v_t, v_uid) || jsonb_build_object(
        'building_id', v_building,
        'notice_id', v_id,
        'notice_kind', 'rent_change',
        'rent', p_monthly_rent,
        'month', p_from_month
      )
    );
  end if;
  return v_id;
end;
$$;

revoke execute on function public.post_rent_notice(uuid, date, integer, text) from public, anon;
grant execute on function public.post_rent_notice(uuid, date, integer, text) to authenticated;

-- 8. Taking a notice down -------------------------------------------------------------------------
-- The landlord side of the building, not while suspended; not a rent change
-- (its rent is changed on the tenancy's Bills and dues card). Tells nobody;
-- tenants then see only that it was taken down.

create or replace function public.remove_building_notice(p_notice_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_n public.building_notices%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();
  select * into v_n from public.building_notices where id = p_notice_id for update;
  if v_n.id is null or v_n.building_id not in (select public.managed_building_ids()) or v_n.kind = 'rent_change' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_n.removed_at is not null then
    raise exception 'notice_changed' using errcode = 'P0001';
  end if;
  update public.building_notices set removed_at = now(), removed_by = v_uid where id = v_n.id;
end;
$$;

revoke execute on function public.remove_building_notice(uuid) from public, anon;
grant execute on function public.remove_building_notice(uuid) to authenticated;

-- 9. Reading notices ----------------------------------------------------------------------------

-- The caller's buildings for the notice board: those of the landlord side
-- first, then those where the caller rents (active tenancies). With the
-- units the caller rents there, how many active tenants the building has,
-- open alerts the caller was told about, and the caller's unread notices.
create or replace function public.my_board_buildings()
returns table (
  building_id uuid,
  building_name text,
  area_id integer,
  my_side text,
  unit_labels text[],
  tenants_count integer,
  open_alerts integer,
  unread_notices integer,
  can_post boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select b.id, 'landlord'::text as side, 0 as ord, b.created_at
    from public.buildings b
    where b.id in (select public.managed_building_ids())
    union all
    select distinct b.id, 'tenant'::text, 1, b.created_at
    from public.tenancies t
    join public.units u on u.id = t.unit_id
    join public.buildings b on b.id = u.building_id
    where t.tenant_id = (select auth.uid()) and t.status = 'active'
      and b.id not in (select public.managed_building_ids())
  )
  select b.id, b.name, b.area_id, m.side,
    case when m.side = 'tenant' then (
      select array_agg(u.label order by u.label)
      from public.tenancies t join public.units u on u.id = t.unit_id
      where u.building_id = b.id and t.tenant_id = (select auth.uid()) and t.status = 'active'
    ) end,
    (select count(distinct t.tenant_id)::integer
      from public.tenancies t join public.units u on u.id = t.unit_id
      where u.building_id = b.id and t.status = 'active'),
    (select count(*)::integer from public.building_alerts a
      where a.building_id = b.id and public.alert_state(a.closed_at, a.close_kind, a.created_at) = 'open'
        and (m.side = 'landlord' or a.id in (select public.my_alert_ids()))),
    (select count(*)::integer from public.building_notice_recipients r
      join public.building_notices n on n.id = r.notice_id
      where n.building_id = b.id and r.user_id = (select auth.uid()) and r.read_at is null and n.removed_at is null),
    m.side = 'landlord' and not exists (
      select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_banned
    )
  from mine m
  join public.buildings b on b.id = m.id
  order by m.ord, m.created_at, b.id
  limit 200;
$$;

revoke execute on function public.my_board_buildings() from public, anon;
grant execute on function public.my_board_buildings() to authenticated;

-- The menu's numbers: unread notices and open alerts the caller was told about.
create or replace function public.my_board_counts()
returns table (unread_notices integer, open_alerts integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::integer from public.building_notice_recipients r
      join public.building_notices n on n.id = r.notice_id
      where r.user_id = (select auth.uid()) and r.read_at is null and n.removed_at is null),
    (select count(*)::integer from public.building_alert_members m
      join public.building_alerts a on a.id = m.alert_id
      where m.user_id = (select auth.uid())
        and public.alert_state(a.closed_at, a.close_kind, a.created_at) = 'open');
$$;

revoke execute on function public.my_board_counts() from public, anon;
grant execute on function public.my_board_counts() to authenticated;

-- One building's notices, newest first (up to 100). The landlord side sees
-- every notice with who it reached and how many read it; a tenant sees the
-- notices that reached them (not taken down). Nobody else gets a row.
create or replace function public.building_notice_list(p_building_id uuid)
returns table (
  id uuid,
  kind text,
  title text,
  body text,
  starts_at timestamptz,
  ends_at timestamptz,
  audience text,
  unit_labels text[],
  tenancy_id uuid,
  rent_unit_label text,
  from_month date,
  new_rent integer,
  old_rent integer,
  posted_by_name text,
  created_at timestamptz,
  removed_at timestamptz,
  my_read_at timestamptz,
  recipients_total integer,
  recipients_read integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with side as (select public.building_side(p_building_id) as s)
  select n.id, n.kind, n.title, n.body, n.starts_at, n.ends_at, n.audience,
    case when side.s = 'landlord' and n.audience = 'units' then (
      select array_agg(u.label order by u.label)
      from public.building_notice_units nu join public.units u on u.id = nu.unit_id
      where nu.notice_id = n.id
    ) end,
    n.tenancy_id,
    (select u.label from public.tenancies t join public.units u on u.id = t.unit_id where t.id = n.tenancy_id),
    n.from_month, n.new_rent, n.old_rent,
    (select p.full_name from public.profiles p where p.id = n.posted_by),
    n.created_at, n.removed_at,
    (select r.read_at from public.building_notice_recipients r
      where r.notice_id = n.id and r.user_id = (select auth.uid())),
    case when side.s = 'landlord' then
      (select count(*)::integer from public.building_notice_recipients r where r.notice_id = n.id) end,
    case when side.s = 'landlord' then
      (select count(*)::integer from public.building_notice_recipients r where r.notice_id = n.id and r.read_at is not null) end
  from public.building_notices n, side
  where n.building_id = p_building_id
    and (
      side.s = 'landlord'
      or (n.removed_at is null and n.id in (select public.my_notice_ids()))
    )
  order by n.created_at desc, n.id
  limit 100;
$$;

revoke execute on function public.building_notice_list(uuid) from public, anon;
grant execute on function public.building_notice_list(uuid) to authenticated;

-- One notice for its page: the landlord side of the building and the
-- tenants it reached (also after their tenancy ended). A tenant does not get
-- the title and text of a notice that was taken down. Nobody else gets a row.
create or replace function public.notice_info(p_notice_id uuid)
returns table (
  id uuid,
  building_id uuid,
  building_name text,
  area_id integer,
  kind text,
  title text,
  body text,
  starts_at timestamptz,
  ends_at timestamptz,
  audience text,
  unit_labels text[],
  tenancy_id uuid,
  rent_unit_label text,
  rent_tenant_name text,
  from_month date,
  new_rent integer,
  old_rent integer,
  notice_days_agreed smallint,
  posted_by_name text,
  created_at timestamptz,
  removed_at timestamptz,
  removed_by_name text,
  my_side text,
  my_read_at timestamptz,
  my_tenancy_id uuid,
  recipients_total integer,
  recipients_read integer,
  can_remove boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with n as (
    select x.*,
      case
        when x.building_id in (select public.managed_building_ids()) then 'landlord'
        when x.id in (select public.my_notice_ids()) then 'tenant'
      end as side
    from public.building_notices x
    where x.id = p_notice_id
  )
  select n.id, n.building_id, b.name, b.area_id, n.kind,
    case when n.side = 'tenant' and n.removed_at is not null then null else n.title end,
    case when n.side = 'tenant' and n.removed_at is not null then null else n.body end,
    n.starts_at, n.ends_at, n.audience,
    case when n.side = 'landlord' and n.audience = 'units' then (
      select array_agg(u.label order by u.label)
      from public.building_notice_units nu join public.units u on u.id = nu.unit_id
      where nu.notice_id = n.id
    ) end,
    n.tenancy_id,
    (select u.label from public.tenancies t join public.units u on u.id = t.unit_id where t.id = n.tenancy_id),
    (select p.full_name from public.tenancies t join public.profiles p on p.id = t.tenant_id where t.id = n.tenancy_id),
    n.from_month, n.new_rent, n.old_rent, n.notice_days_agreed,
    (select p.full_name from public.profiles p where p.id = n.posted_by),
    n.created_at, n.removed_at,
    (select p.full_name from public.profiles p where p.id = n.removed_by),
    n.side,
    (select r.read_at from public.building_notice_recipients r
      where r.notice_id = n.id and r.user_id = (select auth.uid())),
    (select r.tenancy_id from public.building_notice_recipients r
      where r.notice_id = n.id and r.user_id = (select auth.uid())),
    case when n.side = 'landlord' then
      (select count(*)::integer from public.building_notice_recipients r where r.notice_id = n.id) end,
    case when n.side = 'landlord' then
      (select count(*)::integer from public.building_notice_recipients r where r.notice_id = n.id and r.read_at is not null) end,
    n.side = 'landlord' and n.kind <> 'rent_change' and n.removed_at is null
      and not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_banned)
  from n
  join public.buildings b on b.id = n.building_id
  where n.side is not null;
$$;

revoke execute on function public.notice_info(uuid) from public, anon;
grant execute on function public.notice_info(uuid) to authenticated;

-- Who a notice reached and when each read it: the landlord side only.
create or replace function public.notice_readers(p_notice_id uuid)
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  unit_label text,
  tenancy_status public.tenancy_status,
  read_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.user_id, p.full_name, p.avatar_url, u.label, t.status, r.read_at
  from public.building_notice_recipients r
  join public.building_notices n on n.id = r.notice_id
  join public.profiles p on p.id = r.user_id
  join public.tenancies t on t.id = r.tenancy_id
  join public.units u on u.id = t.unit_id
  where r.notice_id = p_notice_id
    and n.building_id in (select public.managed_building_ids())
  order by r.read_at is null, u.label, p.full_name
  limit 500;
$$;

revoke execute on function public.notice_readers(uuid) from public, anon;
grant execute on function public.notice_readers(uuid) to authenticated;

-- What the notice form needs: the building's active tenancies with their
-- unit, tenant, today's rent, the first month, the last month with rent paid
-- and the agreement's notice period for rent increases (H5). Landlord side only.
create or replace function public.notice_form_tenancies(p_building_id uuid)
returns table (
  tenancy_id uuid,
  unit_id uuid,
  unit_label text,
  floor_no smallint,
  tenant_name text,
  rent_now integer,
  start_month date,
  last_paid_month date,
  rent_notice_days smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, u.id, u.label, u.floor_no, p.full_name,
    public.rent_for_month(t.id, date_trunc('month', (now() at time zone 'Asia/Dhaka')::date::timestamp)::date),
    date_trunc('month', t.start_date::timestamp)::date,
    (select max(x.for_month) from public.rent_payments x
      where x.tenancy_id = t.id and x.kind = 'rent' and x.voided_at is null),
    (select a.rent_notice_days from public.tenancy_agreements a where a.tenancy_id = t.id)
  from public.tenancies t
  join public.units u on u.id = t.unit_id
  join public.profiles p on p.id = t.tenant_id
  where u.building_id = p_building_id
    and t.status = 'active'
    and p_building_id in (select public.managed_building_ids())
  order by u.floor_no nulls last, u.label, p.full_name
  limit 500;
$$;

revoke execute on function public.notice_form_tenancies(uuid) from public, anon;
grant execute on function public.notice_form_tenancies(uuid) to authenticated;

-- Opening a notice reads it: the caller's copy is marked read (the landlord
-- side sees it) and so are the caller's notifications about it. Returns how
-- many notifications.
create or replace function public.mark_notice_read(p_notice_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  update public.building_notice_recipients
  set read_at = now()
  where notice_id = p_notice_id and user_id = v_uid and read_at is null;
  update public.notifications
  set read_at = now()
  where user_id = v_uid
    and read_at is null
    and type = 'building_notice'
    and data ->> 'notice_id' = p_notice_id::text;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_notice_read(uuid) from public, anon;
grant execute on function public.mark_notice_read(uuid) to authenticated;

-- 10. Sending an emergency alert -------------------------------------------------------------
-- Any member of the building: its landlord side or a tenant with an active
-- tenancy there, not while suspended. When an alert of the same kind is
-- already open in the building, that one is returned (created false) and
-- nobody is told again. Otherwise everyone in the building is written down
-- as the alert's members and told at once (building_alert), except the
-- sender. A member sends at most 3 alerts per building in 24 hours.

create or replace function public.raise_building_alert(
  p_building_id uuid,
  p_kind text,
  p_place text,
  p_note text
)
returns table (alert_id uuid, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_side text;
  v_place text := public.board_text(p_place);
  v_note text := public.board_text(p_note);
  v_unit uuid;
  v_unit_label text;
  v_id uuid;
  v_name text;
  v_sender text;
  v_count integer;
  r record;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();
  v_side := public.building_side(p_building_id);
  if v_side is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('fire', 'gas_leak', 'electrical', 'flooding', 'break_in', 'medical', 'lift_stuck', 'other') then
    raise exception 'alert_kind_required' using errcode = '22023';
  end if;
  if (v_place is not null and char_length(v_place) not between 2 and 100)
    or (v_note is not null and char_length(v_note) not between 2 and 300) then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  -- One sender at a time per building, so two people reporting the same fire get one alert.
  select b.name into v_name from public.buildings b where b.id = p_building_id for update;

  select a.id into v_id from public.building_alerts a
  where a.building_id = p_building_id and a.kind = p_kind
    and public.alert_state(a.closed_at, a.close_kind, a.created_at) = 'open'
  order by a.created_at desc
  limit 1;
  if v_id is not null then
    -- The sender may have moved in after it was sent: add them to its list.
    if v_side = 'tenant' then
      insert into public.building_alert_members (alert_id, user_id, side, tenancy_id)
      select v_id, v_uid, 'tenant', t.id
      from public.tenancies t join public.units u on u.id = t.unit_id
      where u.building_id = p_building_id and t.tenant_id = v_uid and t.status = 'active'
      order by t.start_date, t.id
      limit 1
      on conflict on constraint building_alert_members_pkey do nothing;
    else
      insert into public.building_alert_members (alert_id, user_id, side)
      values (v_id, v_uid, 'landlord')
      on conflict on constraint building_alert_members_pkey do nothing;
    end if;
    return query select v_id, false;
    return;
  end if;

  select count(*) into v_count from public.building_alerts a
  where a.building_id = p_building_id and a.raised_by = v_uid and a.created_at > now() - interval '24 hours';
  if v_count >= 3 then
    raise exception 'alert_limit' using errcode = 'P0001';
  end if;

  if v_side = 'tenant' then
    select u.id, u.label into v_unit, v_unit_label
    from public.tenancies t join public.units u on u.id = t.unit_id
    where u.building_id = p_building_id and t.tenant_id = v_uid and t.status = 'active'
    order by t.start_date, t.id
    limit 1;
  end if;

  insert into public.building_alerts (building_id, kind, place, note, raised_by, raised_unit_id)
  values (p_building_id, p_kind, v_place, v_note, v_uid, v_unit)
  returning id into v_id;

  -- Everyone in the building now: the landlord side, then the active tenants.
  insert into public.building_alert_members (alert_id, user_id, side)
  select v_id, x.uid, 'landlord'
  from (
    select m.user_id as uid from public.building_managers m where m.building_id = p_building_id
    union
    select b.created_by from public.buildings b where b.id = p_building_id
  ) x
  on conflict on constraint building_alert_members_pkey do nothing;

  insert into public.building_alert_members (alert_id, user_id, side, tenancy_id)
  select distinct on (t.tenant_id) v_id, t.tenant_id, 'tenant', t.id
  from public.tenancies t
  join public.units u on u.id = t.unit_id
  where u.building_id = p_building_id and t.status = 'active'
    and not exists (
      select 1 from public.building_alert_members m where m.alert_id = v_id and m.user_id = t.tenant_id
    )
  order by t.tenant_id, t.start_date, t.id;

  select p.full_name into v_sender from public.profiles p where p.id = v_uid;
  for r in select m.user_id from public.building_alert_members m where m.alert_id = v_id and m.user_id <> v_uid loop
    perform public.add_notification(
      r.user_id, 'building_alert', null, null,
      jsonb_strip_nulls(jsonb_build_object(
        'title', v_name,
        'building_id', p_building_id,
        'alert_id', v_id,
        'alert_kind', p_kind,
        'member_name', v_sender,
        'unit_label', v_unit_label,
        'state', 'raised'
      ))
    );
  end loop;

  return query select v_id, true;
end;
$$;

revoke execute on function public.raise_building_alert(uuid, text, text, text) from public, anon;
grant execute on function public.raise_building_alert(uuid, text, text, text) to authenticated;

-- 11. Closing an alert ---------------------------------------------------------------------------
-- The sender or the building's landlord side, not while suspended: all clear
-- or a false alarm, with an optional note. Also after 24 hours, when it
-- already counts as closed. Everyone on its list but the one who closes it
-- is told.

create or replace function public.close_building_alert(p_alert_id uuid, p_close_kind text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_a public.building_alerts%rowtype;
  v_note text := public.board_text(p_note);
  v_name text;
  v_closer text;
  r record;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();
  select * into v_a from public.building_alerts where id = p_alert_id for update;
  if v_a.id is null or not (
    v_a.raised_by = v_uid or v_a.building_id in (select public.managed_building_ids())
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_a.closed_at is not null then
    raise exception 'alert_closed' using errcode = 'P0001';
  end if;
  if p_close_kind is null or p_close_kind not in ('all_clear', 'false_alarm') then
    raise exception 'choice_required' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) not between 2 and 300 then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  update public.building_alerts
  set closed_at = now(), closed_by = v_uid, close_kind = p_close_kind, close_note = v_note
  where id = v_a.id;

  select b.name into v_name from public.buildings b where b.id = v_a.building_id;
  select p.full_name into v_closer from public.profiles p where p.id = v_uid;
  for r in select m.user_id from public.building_alert_members m where m.alert_id = v_a.id and m.user_id <> v_uid loop
    perform public.add_notification(
      r.user_id, 'building_alert', null, null,
      jsonb_build_object(
        'title', v_name,
        'building_id', v_a.building_id,
        'alert_id', v_a.id,
        'alert_kind', v_a.kind,
        'member_name', v_closer,
        'state', 'closed',
        'close_kind', p_close_kind
      )
    );
  end loop;
end;
$$;

revoke execute on function public.close_building_alert(uuid, text, text) from public, anon;
grant execute on function public.close_building_alert(uuid, text, text) to authenticated;

-- 12. "I am safe" --------------------------------------------------------------------------------
-- A member of the alert marks themselves safe (or takes it back) while it is
-- open. Suspended members may too: it is about their safety. Tells nobody;
-- the list on the alert's page shows it.

create or replace function public.set_alert_safe(p_alert_id uuid, p_safe boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_a public.building_alerts%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select a.* into v_a from public.building_alerts a
  join public.building_alert_members m on m.alert_id = a.id and m.user_id = v_uid
  where a.id = p_alert_id;
  if v_a.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if public.alert_state(v_a.closed_at, v_a.close_kind, v_a.created_at) <> 'open' then
    raise exception 'alert_closed' using errcode = 'P0001';
  end if;
  update public.building_alert_members
  set safe_at = case when coalesce(p_safe, false) then coalesce(safe_at, now()) end
  where alert_id = v_a.id and user_id = v_uid;
end;
$$;

revoke execute on function public.set_alert_safe(uuid, boolean) from public, anon;
grant execute on function public.set_alert_safe(uuid, boolean) to authenticated;

-- 13. Reading alerts ---------------------------------------------------------------------------------

-- One alert for its page: its members (everyone told about it, and the
-- sender) and the building's landlord side now. Nobody else gets a row.
create or replace function public.alert_info(p_alert_id uuid)
returns table (
  id uuid,
  building_id uuid,
  building_name text,
  area_id integer,
  kind text,
  place text,
  note text,
  raised_by_name text,
  raised_unit_label text,
  raised_by_me boolean,
  created_at timestamptz,
  state text,
  closed_at timestamptz,
  closed_by_name text,
  close_note text,
  my_side text,
  is_member boolean,
  my_safe_at timestamptz,
  members_total integer,
  members_safe integer,
  can_close boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with a as (
    select x.*,
      public.alert_state(x.closed_at, x.close_kind, x.created_at) as st,
      (select m.side from public.building_alert_members m where m.alert_id = x.id and m.user_id = (select auth.uid())) as member_side,
      x.building_id in (select public.managed_building_ids()) as manages
    from public.building_alerts x
    where x.id = p_alert_id
  )
  select a.id, a.building_id, b.name, b.area_id, a.kind, a.place, a.note,
    (select p.full_name from public.profiles p where p.id = a.raised_by),
    (select u.label from public.units u where u.id = a.raised_unit_id),
    a.raised_by = (select auth.uid()),
    a.created_at, a.st, a.closed_at,
    (select p.full_name from public.profiles p where p.id = a.closed_by),
    a.close_note,
    case when a.manages then 'landlord' else a.member_side end,
    a.member_side is not null,
    (select m.safe_at from public.building_alert_members m where m.alert_id = a.id and m.user_id = (select auth.uid())),
    (select count(*)::integer from public.building_alert_members m where m.alert_id = a.id),
    (select count(*)::integer from public.building_alert_members m where m.alert_id = a.id and m.safe_at is not null),
    a.closed_at is null and (a.raised_by = (select auth.uid()) or a.manages)
      and not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_banned)
  from a
  join public.buildings b on b.id = a.building_id
  where a.member_side is not null or a.manages;
$$;

revoke execute on function public.alert_info(uuid) from public, anon;
grant execute on function public.alert_info(uuid) to authenticated;

-- An alert's list: everyone on it, with their unit and when they marked
-- themselves safe. Mobile numbers only for the landlord side, and only of
-- tenants (the same numbers they see on the tenancy pages).
create or replace function public.alert_members(p_alert_id uuid)
returns table (
  user_id uuid,
  full_name text,
  avatar_url text,
  side text,
  unit_label text,
  safe_at timestamptz,
  phone text,
  is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with a as (
    select x.id, x.building_id in (select public.managed_building_ids()) as manages
    from public.building_alerts x
    where x.id = p_alert_id
      and (x.id in (select public.my_alert_ids()) or x.building_id in (select public.managed_building_ids()))
  )
  select m.user_id, p.full_name, p.avatar_url, m.side, u.label, m.safe_at,
    case when a.manages and m.side = 'tenant' then pp.phone end,
    m.user_id = (select auth.uid())
  from a
  join public.building_alert_members m on m.alert_id = a.id
  join public.profiles p on p.id = m.user_id
  left join public.profile_private pp on pp.user_id = m.user_id
  left join public.tenancies t on t.id = m.tenancy_id
  left join public.units u on u.id = t.unit_id
  order by m.safe_at is not null, m.side, u.label nulls first, p.full_name
  limit 500;
$$;

revoke execute on function public.alert_members(uuid) from public, anon;
grant execute on function public.alert_members(uuid) to authenticated;

-- A building's alerts of the last 30 days (up to 20, newest first), for its
-- landlord side and its active tenants.
create or replace function public.building_alert_list(p_building_id uuid)
returns table (
  id uuid,
  kind text,
  state text,
  created_at timestamptz,
  raised_by_name text,
  raised_unit_label text,
  members_total integer,
  members_safe integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.kind, public.alert_state(a.closed_at, a.close_kind, a.created_at), a.created_at,
    (select p.full_name from public.profiles p where p.id = a.raised_by),
    (select u.label from public.units u where u.id = a.raised_unit_id),
    (select count(*)::integer from public.building_alert_members m where m.alert_id = a.id),
    (select count(*)::integer from public.building_alert_members m where m.alert_id = a.id and m.safe_at is not null)
  from public.building_alerts a
  where a.building_id = p_building_id
    and a.created_at > now() - interval '30 days'
    and public.building_side(p_building_id) is not null
  order by a.created_at desc, a.id
  limit 20;
$$;

revoke execute on function public.building_alert_list(uuid) from public, anon;
grant execute on function public.building_alert_list(uuid) to authenticated;

-- Open alerts the caller was told about (or sent), for the red banner on
-- every dashboard page.
create or replace function public.my_open_alerts()
returns table (
  id uuid,
  building_id uuid,
  building_name text,
  kind text,
  raised_by_name text,
  raised_unit_label text,
  raised_by_me boolean,
  created_at timestamptz,
  my_safe_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.building_id, b.name, a.kind,
    (select p.full_name from public.profiles p where p.id = a.raised_by),
    (select u.label from public.units u where u.id = a.raised_unit_id),
    a.raised_by = (select auth.uid()),
    a.created_at, m.safe_at
  from public.building_alert_members m
  join public.building_alerts a on a.id = m.alert_id
  join public.buildings b on b.id = a.building_id
  where m.user_id = (select auth.uid())
    and public.alert_state(a.closed_at, a.close_kind, a.created_at) = 'open'
  order by a.created_at desc, a.id
  limit 10;
$$;

revoke execute on function public.my_open_alerts() from public, anon;
grant execute on function public.my_open_alerts() to authenticated;

-- Opening an alert's page reads its news. Returns how many notifications.
create or replace function public.mark_alert_notifications_read(p_alert_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  update public.notifications
  set read_at = now()
  where user_id = v_uid
    and read_at is null
    and type = 'building_alert'
    and data ->> 'alert_id' = p_alert_id::text;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_alert_notifications_read(uuid) from public, anon;
grant execute on function public.mark_alert_notifications_read(uuid) to authenticated;

-- 14. Emergency emails reach everyone --------------------------------------------------------------
-- F9's claim_notification_emails, replaced with the same arguments, result
-- and steps. The only change: emails of emergency alerts (building_alert)
-- are not skipped for members who turned emails off (Sifat, 2026-12-13).

create or replace function public.claim_notification_emails(p_secret text, p_limit integer default 20)
returns table (
  notification_id uuid,
  email text,
  full_name text,
  locale public.app_locale,
  type text,
  data jsonb,
  request_id uuid,
  listing_id uuid,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.email_worker_ok(p_secret) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  update public.notification_emails e
  set status = 'skipped', last_error = 'stale'
  where e.status in ('pending', 'sending', 'failed')
    and e.created_at < now() - interval '24 hours';

  update public.notification_emails e
  set status = 'skipped', last_error = 'turned_off'
  from public.notifications n
  join public.notification_settings s on s.user_id = n.user_id
  where n.id = e.notification_id and e.status = 'pending' and not s.email_enabled
    and n.type <> 'building_alert';

  update public.notification_emails e
  set status = 'skipped', last_error = 'no_email'
  from public.notifications n
  where n.id = e.notification_id and e.status = 'pending'
    and not exists (
      select 1 from auth.users u
      where u.id = n.user_id and u.email is not null and u.email_confirmed_at is not null
    );

  return query
  with picked as (
    select e.notification_id
    from public.notification_emails e
    where e.status = 'pending'
      or (e.status = 'failed' and e.attempts < 3 and e.claimed_at < now() - interval '5 minutes')
      or (e.status = 'sending' and e.attempts < 3 and e.claimed_at < now() - interval '10 minutes')
    order by e.created_at
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
    for update skip locked
  ),
  claimed as (
    update public.notification_emails e
    set status = 'sending', attempts = e.attempts + 1, claimed_at = now()
    from picked
    where e.notification_id = picked.notification_id
    returning e.notification_id
  )
  select n.id, u.email::text, p.full_name, p.preferred_locale, n.type, n.data,
         n.request_id, n.listing_id, n.created_at
  from claimed c
  join public.notifications n on n.id = c.notification_id
  join public.profiles p on p.id = n.user_id
  join auth.users u on u.id = n.user_id
  order by n.created_at;
end;
$$;

revoke execute on function public.claim_notification_emails(text, integer) from public;
grant execute on function public.claim_notification_emails(text, integer) to anon, authenticated;
