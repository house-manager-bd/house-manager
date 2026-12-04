-- H1: tenancy pages (House Manage, Part 2; plan section 1.11).
-- 1. The landlord side (the ad's poster and the building's managers, the
--    same people as managed_listing_ids) sees every tenancy made through
--    their ads on a Tenants page, grouped by building and unit, and opens
--    each one on its own page.
-- 2. The tenant sees their tenancy under "My home": the unit and building,
--    rent, advance, start date, people, the landlord's name and number, the
--    building's house rules and a link to the request's message thread.
-- 3. The landlord side ends a tenancy with an end date and a reason (a fixed
--    code, plus a note for "other"). The unit becomes vacant once nobody
--    rents it through the site any more, so the poster can re-list it
--    (F10). On a mess, the seats go back to the ad while it is live, and a
--    rented mess ad can be re-listed for the beds that are free again.
--    The tenant is told (new notification type tenancy_ended).
--
-- Part 2 rule (PROJECT_STATUS.md, 2026-12-04): this migration only adds
-- (new columns, a new notification type, new functions, and relist_listing
-- replaced with the mess rule), because dev also holds the TO-LET demo data.
-- It adds no table, so the clean-up query (Query B) needs no new step:
-- tenancies and notifications are already deleted there.
-- The whole file is safe to run twice ("if not exists", "or replace",
-- "drop ... if exists").

-- 1. How a tenancy ended ------------------------------------------------------------

alter table public.tenancies
  add column if not exists ended_on date,
  add column if not exists end_reason text,
  add column if not exists end_note text,
  add column if not exists ended_by uuid references public.profiles (id) on delete set null;

comment on column public.tenancies.ended_on is 'H1: the last day of the tenancy (Dhaka date), as the landlord side recorded it.';
comment on column public.tenancies.end_reason is 'H1: why it ended (a fixed code, see tenancies_end_check). The note is only for "other" or extra detail.';
comment on column public.tenancies.ended_by is 'H1: who on the landlord side ended it.';

alter table public.tenancies drop constraint if exists tenancies_end_check;
alter table public.tenancies add constraint tenancies_end_check check (
  (end_reason is null or end_reason in (
    'moved_out', 'agreement_ended', 'mutual', 'unpaid_rent', 'owner_needs', 'rule_breach', 'never_moved_in', 'other'
  ))
  and (end_note is null or char_length(end_note) between 1 and 500)
  -- An ended tenancy always says when and why; an active one never does.
  and (status <> 'ended' or (ended_on is not null and end_reason is not null and ended_at is not null))
  and (status <> 'active' or (ended_on is null and end_reason is null and ended_at is null))
);

-- 2. New notification type -------------------------------------------------------------
--   tenancy_ended   the tenant: the landlord side ended the tenancy

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (
  type in (
    'request_new', 'request_shortlisted', 'request_declined',
    'offer_received', 'offer_taken_back', 'offer_accepted', 'offer_turned_down', 'offer_expired',
    'ad_approved', 'ad_rejected', 'ad_hidden', 'ad_restored',
    'ad_expiring', 'ad_expired', 'request_expired',
    'caretaker_invited', 'caretaker_joined', 'caretaker_declined', 'caretaker_removed', 'caretaker_left',
    'viewing_booked', 'viewing_cancelled', 'viewing_reminder', 'viewing_slots_added',
    'tenancy_ended'
  )
);

-- 3. Helpers ------------------------------------------------------------------------------

-- Places that active tenancies hold in a unit: the people of each tenancy in
-- a mess room (one seat each), otherwise 1 per tenancy. Internal.
create or replace function public.unit_places_taken(p_unit_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case when u.unit_kind = 'mess_room' then t.members_count::integer else 1 end), 0)::integer
  from public.units u
  join public.tenancies t on t.unit_id = u.id and t.status = 'active'
  where u.id = p_unit_id;
$$;

revoke execute on function public.unit_places_taken(uuid) from public, anon, authenticated;

-- Whether tenancies on the site fill the unit: any active tenancy for a flat
-- or room, every bed for a mess room. Internal.
create or replace function public.unit_is_full(p_unit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.unit_places_taken(u.id) >= case when u.unit_kind = 'mess_room' then u.capacity else 1 end
  from public.units u
  where u.id = p_unit_id;
$$;

revoke execute on function public.unit_is_full(uuid) from public, anon, authenticated;

-- 4. Ending a tenancy -----------------------------------------------------------------------
-- The landlord side records that a tenant has left (or will not move in).
-- The end date is a Dhaka date from the day the tenancy was confirmed (or
-- its start date, if earlier) up to today. In one transaction: the tenancy
-- is ended, the unit becomes vacant when no active tenancy is left on it,
-- a live mess ad gets the seats back, and the tenant is told. Locks the ad,
-- then the tenancy, then the unit (the ad first, as accept_offer does).

create or replace function public.end_tenancy(
  p_tenancy_id uuid,
  p_ended_on date,
  p_reason text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_listing_id uuid;
  v_l public.listings%rowtype;
  v_t public.tenancies%rowtype;
  v_unit public.units%rowtype;
  v_note text := nullif(regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g'), '');
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_free integer;
  v_building text;
  v_name text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  select listing_id into v_listing_id from public.tenancies where id = p_tenancy_id;
  if not found or v_listing_id not in (select public.managed_listing_ids()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select * into v_l from public.listings where id = v_listing_id for update;
  select * into v_t from public.tenancies where id = p_tenancy_id for update;
  if v_t.status <> 'active' then
    raise exception 'tenancy_changed' using errcode = 'P0001';
  end if;

  if p_reason is null or p_reason not in (
    'moved_out', 'agreement_ended', 'mutual', 'unpaid_rent', 'owner_needs', 'rule_breach', 'never_moved_in', 'other'
  ) then
    raise exception 'end_reason_required' using errcode = '22023';
  end if;
  if p_reason = 'other' and (v_note is null or char_length(v_note) < 3) then
    raise exception 'end_note_required' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  if p_ended_on is null
    or p_ended_on > v_today
    or p_ended_on < least(v_t.start_date, (v_t.created_at at time zone 'Asia/Dhaka')::date)
  then
    raise exception 'end_date_invalid' using errcode = '22023';
  end if;

  update public.tenancies
  set status = 'ended', ended_on = p_ended_on, end_reason = p_reason, end_note = v_note,
      ended_by = v_uid, ended_at = now()
  where id = p_tenancy_id;

  select * into v_unit from public.units where id = v_t.unit_id for update;

  -- Free again once nobody rents it through the site. On a mess with other
  -- tenants left, the unit stays occupied; the beds can be re-listed.
  if v_unit.status = 'occupied' and public.unit_places_taken(v_unit.id) = 0 then
    update public.units set status = 'vacant' where id = v_unit.id;
  end if;

  -- The unit's live mess ad (paused or hidden too; the tenancy's own ad, or a
  -- newer one for the free beds) gets the seats back, never more than the
  -- beds that are free now.
  if v_unit.unit_kind = 'mess_room' then
    v_free := v_unit.capacity - public.unit_places_taken(v_unit.id);
    update public.listings
    set open_slots = least(open_slots + v_t.members_count, v_free, 30)
    where unit_id = v_unit.id
      and listing_type = 'mess_seat'
      and status in ('active', 'hidden')
      and open_slots < least(open_slots + v_t.members_count, v_free, 30);
  end if;

  -- The tenant hears about it (F9: nobody is told about their own action).
  -- No free text: the note is on the tenancy's page, not in the notification.
  if v_t.tenant_id is distinct from v_uid then
    select b.name into v_building from public.buildings b where b.id = v_unit.building_id;
    select full_name into v_name from public.profiles where id = v_uid;
    perform public.add_notification(
      v_t.tenant_id, 'tenancy_ended', v_t.request_id, v_t.listing_id,
      jsonb_build_object(
        'title', v_building,
        'listing_type', v_l.listing_type,
        'unit_label', v_unit.label,
        'member_name', v_name,
        'ended_on', p_ended_on,
        'end_reason', p_reason,
        'tenancy_id', p_tenancy_id
      )
    );
  end if;
end;
$$;

revoke execute on function public.end_tenancy(uuid, date, text, text) from public, anon;
grant execute on function public.end_tenancy(uuid, date, text, text) to authenticated;

-- 5. Re-listing a mess with beds free again ------------------------------------------------
-- relist_listing (F10) refused any unit with an active tenancy. A mess room
-- with tenants left but beds free can now be re-listed for those beds:
-- open_slots is the free beds (or fewer, if the old ad offered fewer).
-- Otherwise the same as F10.

create or replace function public.relist_listing(p_listing_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.listings%rowtype;
  v_unit public.units%rowtype;
  v_role public.manager_role;
  v_posted_as public.posted_as;
  v_type public.listing_type;
  v_allowed public.listing_type[];
  v_open record;
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_phone text;
  v_whatsapp text;
  v_taken integer;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  select * into v_old from public.listings where id = p_listing_id;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_unit from public.units where id = v_old.unit_id for update;
  if not (v_old.posted_by = v_uid or public.can_manage_building(v_unit.building_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_old.status not in ('rented', 'expired') then
    raise exception 'wrong_status' using errcode = 'P0001';
  end if;

  select id, posted_by, status into v_open
  from public.listings
  where unit_id = v_unit.id and status in ('draft', 'pending_review', 'active', 'hidden');
  if found then
    if v_open.status = 'draft' and v_open.posted_by = v_uid then
      return v_open.id;
    end if;
    raise exception 'unit_has_open_listing' using errcode = 'P0001';
  end if;

  -- H1: a mess room with free beds can be re-listed while other tenants stay.
  if public.unit_is_full(v_unit.id) then
    raise exception 'unit_has_tenancy' using errcode = 'P0001';
  end if;
  v_taken := public.unit_places_taken(v_unit.id);
  if v_unit.status = 'occupied' then
    update public.units set status = 'vacant' where id = v_unit.id;
  end if;

  -- Who is posting follows from the person's link to the building (as in
  -- create_listing_draft).
  select role into v_role from public.building_managers
  where building_id = v_unit.building_id and user_id = v_uid;
  v_posted_as := case
    when v_role = 'owner' then 'owner'
    when v_role = 'caretaker' then 'caretaker'
    else 'tenant_sublet'
  end;
  -- Keep the old ad type when it still fits the unit and the poster.
  v_allowed := case
    when v_unit.unit_kind = 'mess_room' then array['mess_seat']::public.listing_type[]
    when v_posted_as = 'tenant_sublet' then array['sublet', 'room']::public.listing_type[]
    when v_unit.unit_kind = 'room' then array['room', 'sublet']::public.listing_type[]
    else array['flat', 'room', 'sublet']::public.listing_type[]
  end;
  v_type := case when v_old.listing_type = any (v_allowed) then v_old.listing_type else v_allowed[1] end;

  insert into public.listings (
    unit_id, posted_by, posted_as, owner_name, sublet_consent, listing_type, tenant_types,
    title, description, open_slots, max_occupants, monthly_rent, rent_negotiable,
    advance_months, service_charge, electricity, water, gas_bill, other_charges,
    extra_rules, agreement_required, dmp_form_required, available_from, relisted_from
  ) values (
    v_unit.id, v_uid, v_posted_as,
    case when v_posted_as = 'caretaker' then coalesce(v_old.owner_name, public.default_owner_name(v_unit.building_id)) end,
    -- A subletting tenant confirms the owner's permission again.
    false,
    v_type, v_old.tenant_types, v_old.title, v_old.description,
    -- A rented ad has no places left; offer the free beds (the whole unit
    -- when nobody rents it through the site) again.
    case when v_type = 'mess_seat'
      then greatest(1, least(
        v_unit.capacity - v_taken,
        case when v_old.open_slots > 0 then v_old.open_slots else v_unit.capacity end
      ))
      else 1 end,
    v_old.max_occupants, v_old.monthly_rent, v_old.rent_negotiable,
    v_old.advance_months, v_old.service_charge, v_old.electricity, v_old.water, v_old.gas_bill,
    v_old.other_charges, v_old.extra_rules, v_old.agreement_required, v_old.dmp_form_required,
    case when v_old.available_from >= v_today then v_old.available_from end,
    v_old.id
  )
  returning id into v_id;

  -- The old numbers when the same person posts again, otherwise the new
  -- poster's own number.
  if v_old.posted_by = v_uid then
    select contact_phone, whatsapp into v_phone, v_whatsapp
    from public.listing_private where listing_id = v_old.id;
  end if;
  if v_phone is null then
    select phone into v_phone from public.profile_private where user_id = v_uid;
    v_whatsapp := null;
  end if;
  insert into public.listing_private (listing_id, contact_phone, whatsapp) values (v_id, v_phone, v_whatsapp);

  return v_id;
end;
$$;

revoke execute on function public.relist_listing(uuid) from public, anon;
grant execute on function public.relist_listing(uuid) to authenticated;

-- 6. Read functions --------------------------------------------------------------------------
-- security definer, so the pages get exactly these columns: the tenant
-- reads their own tenancies, the landlord side the tenancies of the ads it
-- manages. Admins read tenancies through the table (F8 policy) but get no
-- tenancy pages: those show phone numbers and the exact address.

-- The Tenants page: every tenancy of the caller's ads (active and ended),
-- by building and unit.
create or replace function public.managed_tenancies()
returns table (
  id uuid,
  status public.tenancy_status,
  request_id uuid,
  listing_id uuid,
  listing_title text,
  listing_type public.listing_type,
  building_id uuid,
  building_name text,
  area_id integer,
  unit_id uuid,
  unit_label text,
  unit_kind public.unit_kind,
  floor_no smallint,
  tenant_id uuid,
  tenant_name text,
  tenant_avatar text,
  members_count smallint,
  household_type public.household_type,
  start_date date,
  monthly_rent integer,
  advance_amount integer,
  created_at timestamptz,
  ended_on date,
  end_reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id, t.status, t.request_id, t.listing_id, l.title, l.listing_type,
    b.id, b.name, b.area_id, u.id, u.label, u.unit_kind, u.floor_no,
    t.tenant_id, p.full_name, p.avatar_url, t.members_count, r.household_type,
    t.start_date, t.monthly_rent, t.advance_amount, t.created_at,
    t.ended_on, t.end_reason
  from public.tenancies t
  join public.listings l on l.id = t.listing_id
  join public.units u on u.id = t.unit_id
  join public.buildings b on b.id = u.building_id
  join public.profiles p on p.id = t.tenant_id
  join public.rental_requests r on r.id = t.request_id
  where t.listing_id in (select public.managed_listing_ids())
  order by b.name, b.id, u.label, t.status = 'active' desc, t.start_date desc, t.created_at desc
  limit 500;
$$;

revoke execute on function public.managed_tenancies() from public, anon;
grant execute on function public.managed_tenancies() to authenticated;

-- My home: the caller's own tenancies, active first.
create or replace function public.my_tenancies()
returns table (
  id uuid,
  status public.tenancy_status,
  request_id uuid,
  listing_id uuid,
  listing_title text,
  listing_type public.listing_type,
  building_id uuid,
  building_name text,
  area_id integer,
  unit_label text,
  unit_kind public.unit_kind,
  landlord_name text,
  members_count smallint,
  start_date date,
  monthly_rent integer,
  created_at timestamptz,
  ended_on date,
  cover_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id, t.status, t.request_id, t.listing_id, l.title, l.listing_type,
    b.id, b.name, b.area_id, u.label, u.unit_kind,
    p.full_name, t.members_count, t.start_date, t.monthly_rent, t.created_at, t.ended_on,
    (select ph.storage_path from public.listing_photos ph
      where ph.listing_id = l.id order by ph.sort_order limit 1)
  from public.tenancies t
  join public.listings l on l.id = t.listing_id
  join public.units u on u.id = t.unit_id
  join public.buildings b on b.id = u.building_id
  left join public.profiles p on p.id = t.landlord_id
  where t.tenant_id = (select auth.uid())
  order by t.status = 'active' desc, t.start_date desc, t.created_at desc
  limit 50;
$$;

revoke execute on function public.my_tenancies() from public, anon;
grant execute on function public.my_tenancies() to authenticated;

-- One tenancy's page, for the tenant or the landlord side (no row for
-- anybody else). The tenant gets the ad's contact number (as on the request
-- page since F8), the landlord side the tenant's mobile number.
create or replace function public.tenancy_info(p_tenancy_id uuid)
returns table (
  id uuid,
  status public.tenancy_status,
  my_side text,
  request_id uuid,
  listing_id uuid,
  listing_title text,
  listing_type public.listing_type,
  listing_status public.listing_status,
  posted_as public.posted_as,
  extra_rules text,
  cover_path text,
  unit_id uuid,
  unit_label text,
  unit_kind public.unit_kind,
  floor_no smallint,
  unit_status public.unit_status,
  building_id uuid,
  building_name text,
  area_id integer,
  landmark text,
  house_no text,
  road_address text,
  house_rules jsonb,
  landlord_id uuid,
  landlord_name text,
  landlord_avatar text,
  landlord_phone text,
  tenant_id uuid,
  tenant_name text,
  tenant_avatar text,
  tenant_phone text,
  household_type public.household_type,
  occupation text,
  members_count smallint,
  start_date date,
  monthly_rent integer,
  advance_amount integer,
  created_at timestamptz,
  ended_on date,
  end_reason text,
  end_note text,
  ended_at timestamptz,
  ended_by_name text,
  can_end boolean,
  can_relist boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with x as (
    select
      t.*,
      case
        when t.tenant_id = (select auth.uid()) then 'tenant'
        when t.listing_id in (select public.managed_listing_ids()) then 'landlord'
      end as side,
      exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_banned) as me_banned
    from public.tenancies t
    where t.id = p_tenancy_id
  )
  select
    x.id, x.status, x.side, x.request_id, x.listing_id,
    l.title, l.listing_type, l.status, l.posted_as, l.extra_rules,
    (select ph.storage_path from public.listing_photos ph
      where ph.listing_id = l.id order by ph.sort_order limit 1),
    u.id, u.label, u.unit_kind, u.floor_no, u.status,
    b.id, b.name, b.area_id, b.landmark, bp.house_no, bp.road_address, b.house_rules,
    x.landlord_id, landlord.full_name, landlord.avatar_url,
    case when x.side = 'tenant' then lp.contact_phone end,
    x.tenant_id, tenant.full_name, tenant.avatar_url,
    case when x.side = 'landlord' then tp.phone end,
    r.household_type, r.occupation,
    x.members_count, x.start_date, x.monthly_rent, x.advance_amount, x.created_at,
    x.ended_on, x.end_reason, x.end_note, x.ended_at, ender.full_name,
    x.side = 'landlord' and x.status = 'active' and not x.me_banned,
    x.side = 'landlord' and x.status = 'ended' and not x.me_banned
      and l.status in ('rented', 'expired')
      and not public.unit_has_other_open_listing(u.id, null)
      and not public.unit_is_full(u.id)
  from x
  join public.listings l on l.id = x.listing_id
  join public.units u on u.id = x.unit_id
  join public.buildings b on b.id = u.building_id
  join public.rental_requests r on r.id = x.request_id
  left join public.building_private bp on bp.building_id = b.id
  left join public.listing_private lp on lp.listing_id = l.id
  left join public.profiles landlord on landlord.id = x.landlord_id
  left join public.profiles tenant on tenant.id = x.tenant_id
  left join public.profile_private tp on tp.user_id = x.tenant_id
  left join public.profiles ender on ender.id = x.ended_by
  where x.side is not null;
$$;

revoke execute on function public.tenancy_info(uuid) from public, anon;
grant execute on function public.tenancy_info(uuid) to authenticated;
