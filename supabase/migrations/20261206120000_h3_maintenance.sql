-- H3: maintenance requests (House Manage, Part 2; plan section 1.11).
-- 1. The tenant of an active tenancy reports a problem: a category (water,
--    electricity, gas, doors, walls and so on), urgent or normal, a
--    description and up to 3 photos (a private bucket, read through
--    short-lived signed links).
-- 2. The landlord side (the ad's poster and the building's managers, the
--    same people as in H1 and H2) moves it from open to in progress, done or
--    declined, each time with a note the tenant can read (needed to decline,
--    and for an update that keeps it in progress). The tenant can withdraw a
--    request that is still open.
-- 3. Every change is kept as an update row, so both sides see the whole
--    story on the request's page.
-- 4. The landlord side is told about each new request (maintenance_new) and
--    the tenant about each change (maintenance_updated), in the app and by
--    email. Neither carries the description or a note (F9: no free text).
-- 5. The landlord side sees every request on its tenancies, by building,
--    on the Maintenance page; both sides see a tenancy's requests on the
--    tenancy page (and the tenant on My home).
--
-- Part 2 rule (PROJECT_STATUS.md, 2026-12-04): this migration only adds (two
-- new tables, a private bucket, two notification types, new functions),
-- because dev also holds the TO-LET demo data. The clean-up query (Query B
-- in docs/testing/demo-setup.md) deletes maintenance_requests rows before
-- tenancies. The whole file is safe to run twice ("if not exists",
-- "or replace", "drop ... if exists", "on conflict").

-- 1. Requests and their updates ------------------------------------------------------------

create table if not exists public.maintenance_requests (
  -- Made by the browser, so the photos can be uploaded to <tenant>/<id>/
  -- before the request is saved (raise_maintenance_request checks them).
  id uuid primary key,
  -- A tenancy with requests cannot be deleted (clean-up deletes them first).
  tenancy_id uuid not null references public.tenancies (id) on delete restrict,
  building_id uuid not null references public.buildings (id) on delete restrict,
  raised_by uuid references public.profiles (id) on delete set null,
  category text not null check (category in (
    'plumbing', 'water', 'electrical', 'gas', 'doors_windows',
    'walls_roof', 'lift_generator', 'pests', 'common_area', 'other'
  )),
  priority text not null check (priority in ('normal', 'urgent')),
  description text not null check (char_length(description) between 10 and 1000),
  -- <tenant id>/<request id>/<file> in the private maintenance-photos bucket.
  photo_paths text[] not null default '{}'::text[] check (cardinality(photo_paths) <= 3),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  -- The last change (a status or a note).
  updated_at timestamptz not null default now(),
  -- When it was done, declined or withdrawn.
  closed_at timestamptz,
  constraint maintenance_requests_closed_check check (
    (status in ('open', 'in_progress') and closed_at is null)
    or (status in ('done', 'declined', 'withdrawn') and closed_at is not null)
  )
);

comment on table public.maintenance_requests is
  'H3: a problem the tenant reported in a rented unit. Written only by raise_maintenance_request, update_maintenance_request and withdraw_maintenance_request; read by the tenancy''s two sides.';

create index if not exists maintenance_requests_tenancy_idx on public.maintenance_requests (tenancy_id, created_at desc);
create index if not exists maintenance_requests_building_idx on public.maintenance_requests (building_id, status);
create index if not exists maintenance_requests_raised_by_idx on public.maintenance_requests (raised_by);

-- One row for every change after the report: a new status (or the same
-- one, in progress, with a progress note) and the note that came with it.
create table if not exists public.maintenance_updates (
  id uuid primary key default gen_random_uuid(),
  maintenance_id uuid not null references public.maintenance_requests (id) on delete cascade,
  status text not null check (status in ('in_progress', 'done', 'declined', 'withdrawn')),
  note text check (note is null or char_length(note) between 1 and 500),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.maintenance_updates is
  'H3: the story of a maintenance request (status changes and notes). Written only by the maintenance functions.';

create index if not exists maintenance_updates_request_idx on public.maintenance_updates (maintenance_id, created_at);
create index if not exists maintenance_updates_by_idx on public.maintenance_updates (updated_by);

alter table public.maintenance_requests enable row level security;
alter table public.maintenance_updates enable row level security;

-- The tenancy's tenant and its landlord side read (rent_tenancy_ids, H2: the
-- same two sides as for receipts). Admins are not included.
drop policy if exists "tenants and landlords read maintenance requests" on public.maintenance_requests;
create policy "tenants and landlords read maintenance requests"
  on public.maintenance_requests for select to authenticated
  using (tenancy_id in (select public.rent_tenancy_ids()));

drop policy if exists "tenants and landlords read maintenance updates" on public.maintenance_updates;
create policy "tenants and landlords read maintenance updates"
  on public.maintenance_updates for select to authenticated
  using (maintenance_id in (
    select m.id from public.maintenance_requests m
    where m.tenancy_id in (select public.rent_tenancy_ids())
  ));

revoke all on public.maintenance_requests from anon;
revoke all on public.maintenance_updates from anon;
revoke insert, update, delete on public.maintenance_requests from authenticated;
revoke insert, update, delete on public.maintenance_updates from authenticated;
grant select on public.maintenance_requests to authenticated;
grant select on public.maintenance_updates to authenticated;

-- 2. Private bucket for the photos ----------------------------------------------------------
-- Files at <tenant id>/<request id>/<random id>.webp (or .jpg). The tenant
-- uploads only while holding an active tenancy and only for a request that
-- does not exist yet (a saved request's photos never change). The tenancy's
-- two sides read a photo once it belongs to a request. Signed links only.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('maintenance-photos', 'maintenance-photos', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "tenants upload photos for a new maintenance request" on storage.objects;
create policy "tenants upload photos for a new maintenance request"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'maintenance-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$'
    and exists (
      select 1 from public.tenancies t
      where t.tenant_id = (select auth.uid()) and t.status = 'active'
    )
    and not exists (
      select 1 from public.maintenance_requests m where m.id::text = (storage.foldername(name))[2]
    )
  );

drop policy if exists "tenants and landlords read maintenance photos" on storage.objects;
create policy "tenants and landlords read maintenance photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'maintenance-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      -- RLS on maintenance_requests limits this to the caller's tenancies.
      or name in (select unnest(m.photo_paths) from public.maintenance_requests m)
    )
  );

-- An upload that never became part of a request (saving failed or the
-- tenant removed it before sending).
drop policy if exists "tenants delete unused maintenance photos" on storage.objects;
create policy "tenants delete unused maintenance photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'maintenance-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.maintenance_requests m where name = any (m.photo_paths))
  );

-- 3. New notification types ----------------------------------------------------------------
--   maintenance_new      the landlord side: the tenant reported a problem
--   maintenance_updated  the tenant: the landlord side changed the status or added a note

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
    'maintenance_new', 'maintenance_updated'
  )
);

-- 4. Limits ----------------------------------------------------------------------------------
-- Also in src/lib/validation/maintenance.ts.
--   3 photos, 10 to 1000 characters of description, notes up to 500,
--   10 requests open at once per tenancy, 5 new requests per tenancy a day.

-- 5. Reporting a problem ---------------------------------------------------------------------
-- The tenant of an active tenancy. p_id is the id the browser made for the
-- photo folder; sending the same id again (a retry after a lost answer)
-- returns it without a second request. Locks the tenancy, so the limits
-- hold when two reports arrive at once. Returns the request's id.

create or replace function public.raise_maintenance_request(
  p_id uuid,
  p_tenancy_id uuid,
  p_category text,
  p_priority text,
  p_description text,
  p_photo_paths text[] default '{}'::text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_existing public.maintenance_requests%rowtype;
  v_description text := regexp_replace(coalesce(p_description, ''), '^\s+|\s+$', '', 'g');
  v_paths text[] := coalesce(p_photo_paths, '{}'::text[]);
  v_path text;
  v_unit public.units%rowtype;
  v_building public.buildings%rowtype;
  v_type public.listing_type;
  v_name text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  if p_id is null or public.rent_tenancy_side(p_tenancy_id) is distinct from 'tenant' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select * into v_t from public.tenancies where id = p_tenancy_id for update;

  -- A retry of a request that was already saved.
  select * into v_existing from public.maintenance_requests where id = p_id;
  if found then
    if v_existing.tenancy_id = p_tenancy_id and v_existing.raised_by = v_uid then
      return v_existing.id;
    end if;
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if v_t.status <> 'active' then
    raise exception 'tenancy_changed' using errcode = 'P0001';
  end if;
  if p_category is null or p_category not in (
    'plumbing', 'water', 'electrical', 'gas', 'doors_windows',
    'walls_roof', 'lift_generator', 'pests', 'common_area', 'other'
  ) then
    raise exception 'maintenance_category_required' using errcode = '22023';
  end if;
  if p_priority is null or p_priority not in ('normal', 'urgent') then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  if char_length(v_description) < 10 then
    raise exception 'maintenance_description_short' using errcode = '22023';
  end if;
  if char_length(v_description) > 1000 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;

  -- Photos: at most 3, no repeats, each the caller's own upload for this
  -- request, already in the bucket.
  if cardinality(v_paths) > 3 then
    raise exception 'maintenance_photo_limit' using errcode = '22023';
  end if;
  if cardinality(v_paths) <> (select count(distinct p) from unnest(v_paths) p) then
    raise exception 'maintenance_photo_missing' using errcode = '22023';
  end if;
  foreach v_path in array v_paths loop
    if v_path is null
      or v_path !~ ('^' || v_uid::text || '/' || p_id::text || '/[0-9a-f-]{36}\.(webp|jpg)$')
      or not exists (
        select 1 from storage.objects o where o.bucket_id = 'maintenance-photos' and o.name = v_path
      )
    then
      raise exception 'maintenance_photo_missing' using errcode = '22023';
    end if;
  end loop;

  if (
    select count(*) from public.maintenance_requests m
    where m.tenancy_id = p_tenancy_id and m.status in ('open', 'in_progress')
  ) >= 10 then
    raise exception 'maintenance_open_limit' using errcode = 'P0001';
  end if;
  if (
    select count(*) from public.maintenance_requests m
    where m.tenancy_id = p_tenancy_id and m.created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception 'maintenance_daily_limit' using errcode = 'P0001';
  end if;

  select * into v_unit from public.units where id = v_t.unit_id;
  select * into v_building from public.buildings where id = v_unit.building_id;

  insert into public.maintenance_requests (
    id, tenancy_id, building_id, raised_by, category, priority, description, photo_paths
  ) values (
    p_id, p_tenancy_id, v_building.id, v_uid, p_category, p_priority, v_description, v_paths
  );

  -- The landlord side hears about it (not the tenant, F9). No free text:
  -- the description stays on the request's page.
  select listing_type into v_type from public.listings where id = v_t.listing_id;
  select full_name into v_name from public.profiles where id = v_uid;
  perform public.notify_listing_side(
    v_t.listing_id, v_uid, 'maintenance_new', v_t.request_id,
    jsonb_build_object(
      'title', v_building.name,
      'listing_type', v_type,
      'unit_label', v_unit.label,
      'member_name', v_name,
      'category', p_category,
      'priority', p_priority,
      'maintenance_id', p_id,
      'tenancy_id', p_tenancy_id
    )
  );

  return p_id;
end;
$$;

revoke execute on function public.raise_maintenance_request(uuid, uuid, text, text, text, text[]) from public, anon;
grant execute on function public.raise_maintenance_request(uuid, uuid, text, text, text, text[]) to authenticated;

-- 6. The landlord side answers ---------------------------------------------------------------
-- open -> in_progress, done or declined; in_progress -> done or declined, or
-- stays in_progress with a progress note. A note (up to 500 characters) is
-- needed to decline and for a progress note, optional otherwise. Works after
-- the tenancy has ended too, so open requests can be closed. Locks the
-- request. The tenant is told; the note stays on the page.

create or replace function public.update_maintenance_request(
  p_id uuid,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_m public.maintenance_requests%rowtype;
  v_t public.tenancies%rowtype;
  v_note text := nullif(regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g'), '');
  v_unit text;
  v_type public.listing_type;
  v_building text;
  v_name text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  select * into v_m from public.maintenance_requests where id = p_id for update;
  if not found or public.rent_tenancy_side(v_m.tenancy_id) is distinct from 'landlord' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('in_progress', 'done', 'declined') then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  -- What can follow what. Anything else means the request changed meanwhile
  -- (someone else on the landlord side answered, or the tenant withdrew it).
  if not (
    (v_m.status = 'open' and p_status in ('in_progress', 'done', 'declined'))
    or (v_m.status = 'in_progress' and p_status in ('in_progress', 'done', 'declined'))
  ) then
    raise exception 'maintenance_changed' using errcode = 'P0001';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  if (p_status = 'declined' or (p_status = 'in_progress' and v_m.status = 'in_progress'))
    and (v_note is null or char_length(v_note) < 3)
  then
    raise exception 'maintenance_note_required' using errcode = '22023';
  end if;

  update public.maintenance_requests
  set status = p_status,
      updated_at = now(),
      closed_at = case when p_status in ('done', 'declined') then now() end
  where id = v_m.id;

  insert into public.maintenance_updates (maintenance_id, status, note, updated_by)
  values (v_m.id, p_status, v_note, v_uid);

  select * into v_t from public.tenancies where id = v_m.tenancy_id;
  if v_t.tenant_id is distinct from v_uid then
    select u.label into v_unit from public.units u where u.id = v_t.unit_id;
    select listing_type into v_type from public.listings where id = v_t.listing_id;
    select b.name into v_building from public.buildings b where b.id = v_m.building_id;
    select full_name into v_name from public.profiles where id = v_uid;
    perform public.add_notification(
      v_t.tenant_id, 'maintenance_updated', v_t.request_id, v_t.listing_id,
      jsonb_build_object(
        'title', v_building,
        'listing_type', v_type,
        'unit_label', v_unit,
        'member_name', v_name,
        'category', v_m.category,
        'priority', v_m.priority,
        'status', p_status,
        -- A progress note without a new status.
        'changed', p_status <> v_m.status,
        'maintenance_id', v_m.id,
        'tenancy_id', v_t.id
      )
    );
  end if;
end;
$$;

revoke execute on function public.update_maintenance_request(uuid, text, text) from public, anon;
grant execute on function public.update_maintenance_request(uuid, text, text) to authenticated;

-- 7. The tenant withdraws ------------------------------------------------------------------
-- Only while it is still open (nobody has started on it). Tells nobody, as
-- withdrawing a new rental request (F9).

create or replace function public.withdraw_maintenance_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_m public.maintenance_requests%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select * into v_m from public.maintenance_requests where id = p_id for update;
  if not found or public.rent_tenancy_side(v_m.tenancy_id) is distinct from 'tenant' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_m.status <> 'open' then
    raise exception 'maintenance_changed' using errcode = 'P0001';
  end if;

  update public.maintenance_requests
  set status = 'withdrawn', updated_at = now(), closed_at = now()
  where id = v_m.id;

  insert into public.maintenance_updates (maintenance_id, status, note, updated_by)
  values (v_m.id, 'withdrawn', null, v_uid);
end;
$$;

revoke execute on function public.withdraw_maintenance_request(uuid) from public, anon;
grant execute on function public.withdraw_maintenance_request(uuid) to authenticated;

-- 8. Read functions --------------------------------------------------------------------------
-- security definer, for the tenancy's two sides only (no rows for anybody
-- else, admins included, as for the tenancy page and receipts).

-- One tenancy's requests, newest first (the tenancy page and My home).
create or replace function public.tenancy_maintenance_requests(p_tenancy_id uuid)
returns table (
  id uuid,
  category text,
  priority text,
  status text,
  description text,
  photo_count integer,
  created_at timestamptz,
  updated_at timestamptz,
  closed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.category, m.priority, m.status, m.description, cardinality(m.photo_paths),
    m.created_at, m.updated_at, m.closed_at
  from public.maintenance_requests m
  where m.tenancy_id = p_tenancy_id
    -- Checked once (an uncorrelated subquery), not once per row.
    and (select public.rent_tenancy_side(p_tenancy_id)) is not null
  order by m.created_at desc
  limit 200;
$$;

revoke execute on function public.tenancy_maintenance_requests(uuid) from public, anon;
grant execute on function public.tenancy_maintenance_requests(uuid) to authenticated;

-- The Maintenance page: every request on the tenancies of the ads the caller
-- manages, by building; open ones first, urgent first, newest first.
create or replace function public.managed_maintenance_requests()
returns table (
  id uuid,
  category text,
  priority text,
  status text,
  description text,
  photo_count integer,
  created_at timestamptz,
  updated_at timestamptz,
  closed_at timestamptz,
  tenancy_id uuid,
  tenancy_status public.tenancy_status,
  building_id uuid,
  building_name text,
  area_id integer,
  unit_label text,
  tenant_name text,
  tenant_avatar text
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.category, m.priority, m.status, m.description, cardinality(m.photo_paths),
    m.created_at, m.updated_at, m.closed_at,
    t.id, t.status, b.id, b.name, b.area_id, u.label, p.full_name, p.avatar_url
  from public.maintenance_requests m
  join public.tenancies t on t.id = m.tenancy_id
  join public.units u on u.id = t.unit_id
  join public.buildings b on b.id = m.building_id
  left join public.profiles p on p.id = t.tenant_id
  where t.listing_id in (select public.managed_listing_ids())
  order by b.name, b.id,
    m.status in ('open', 'in_progress') desc,
    (m.status in ('open', 'in_progress') and m.priority = 'urgent') desc,
    m.created_at desc
  limit 500;
$$;

revoke execute on function public.managed_maintenance_requests() from public, anon;
grant execute on function public.managed_maintenance_requests() to authenticated;

-- The menu's number and the dashboard line for the landlord side: requests
-- nobody has answered yet, all still open (open or in progress), and the
-- urgent ones among those.
create or replace function public.managed_maintenance_counts()
returns table (new_count integer, open_count integer, urgent_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*) filter (where m.status = 'open')::integer,
    count(*)::integer,
    count(*) filter (where m.priority = 'urgent')::integer
  from public.maintenance_requests m
  join public.tenancies t on t.id = m.tenancy_id
  where m.status in ('open', 'in_progress')
    and t.listing_id in (select public.managed_listing_ids());
$$;

revoke execute on function public.managed_maintenance_counts() from public, anon;
grant execute on function public.managed_maintenance_counts() to authenticated;

-- One request's page, for the tenant or the landlord side. The landlord
-- side also gets the tenant's mobile number (as on the tenancy page).
create or replace function public.maintenance_info(p_id uuid)
returns table (
  id uuid,
  category text,
  priority text,
  status text,
  description text,
  photo_paths text[],
  created_at timestamptz,
  updated_at timestamptz,
  closed_at timestamptz,
  my_side text,
  tenancy_id uuid,
  tenancy_status public.tenancy_status,
  request_id uuid,
  listing_type public.listing_type,
  building_id uuid,
  building_name text,
  area_id integer,
  unit_label text,
  floor_no smallint,
  raised_by_name text,
  tenant_name text,
  tenant_avatar text,
  tenant_phone text,
  can_update boolean,
  can_withdraw boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with x as (
    select m.*, public.rent_tenancy_side(m.tenancy_id) as side,
      exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_banned) as me_banned
    from public.maintenance_requests m
    where m.id = p_id
  )
  select
    x.id, x.category, x.priority, x.status, x.description, x.photo_paths,
    x.created_at, x.updated_at, x.closed_at,
    x.side, t.id, t.status, t.request_id, l.listing_type,
    b.id, b.name, b.area_id, u.label, u.floor_no,
    raiser.full_name, tenant.full_name, tenant.avatar_url,
    case when x.side = 'landlord' then tp.phone end,
    x.side = 'landlord' and x.status in ('open', 'in_progress') and not x.me_banned,
    x.side = 'tenant' and x.status = 'open'
  from x
  join public.tenancies t on t.id = x.tenancy_id
  join public.listings l on l.id = t.listing_id
  join public.units u on u.id = t.unit_id
  join public.buildings b on b.id = x.building_id
  left join public.profiles raiser on raiser.id = x.raised_by
  left join public.profiles tenant on tenant.id = t.tenant_id
  left join public.profile_private tp on tp.user_id = t.tenant_id
  where x.side is not null;
$$;

revoke execute on function public.maintenance_info(uuid) from public, anon;
grant execute on function public.maintenance_info(uuid) to authenticated;

-- The story of one request, oldest first, with who made each change and
-- on which side.
create or replace function public.maintenance_request_updates(p_id uuid)
returns table (
  id uuid,
  status text,
  note text,
  by_name text,
  by_side text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select up.id, up.status, up.note, p.full_name,
    case when up.updated_by = t.tenant_id then 'tenant' else 'landlord' end,
    up.created_at
  from public.maintenance_updates up
  join public.maintenance_requests m on m.id = up.maintenance_id
  join public.tenancies t on t.id = m.tenancy_id
  left join public.profiles p on p.id = up.updated_by
  where up.maintenance_id = p_id
    and (select public.rent_tenancy_side(m2.tenancy_id) from public.maintenance_requests m2 where m2.id = p_id) is not null
  order by up.created_at, up.id
  limit 200;
$$;

revoke execute on function public.maintenance_request_updates(uuid) from public, anon;
grant execute on function public.maintenance_request_updates(uuid) to authenticated;

-- Opening a request's page reads its news: the caller's unread
-- notifications about it are marked read. Returns how many changed.
create or replace function public.mark_maintenance_notifications_read(p_id uuid)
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
    and type in ('maintenance_new', 'maintenance_updated')
    and data ->> 'maintenance_id' = p_id::text;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_maintenance_notifications_read(uuid) from public, anon;
grant execute on function public.mark_maintenance_notifications_read(uuid) to authenticated;
