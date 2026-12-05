-- H2: rent ledger and Section 13 receipts (House Manage, Part 2; plan section 1.11).
-- 1. The landlord side of a tenancy (the ad's poster and the building's
--    managers, the same people as in H1) records each payment: the month
--    (or the advance), the amount, the day it was paid, how (cash, bKash,
--    Nagad, Rocket, bank or other) and an optional transaction ID.
-- 2. Each payment is a receipt, numbered per building like a printed receipt
--    book (1, 2, 3, ...), with the names, building and unit written on it at
--    that moment. Section 13 of the Premises Rent Control Act 1991 asks for a
--    receipt for every payment and a counterfoil; the row is the counterfoil.
-- 3. Receipts are never edited or deleted. A wrong one is voided with a
--    reason: it stays in the book, marked void, and no longer counts.
-- 4. The tenant reads the ledger and every receipt, and is told about each
--    new receipt and each voided one (new notification types rent_received
--    and rent_receipt_voided, in the app and by email).
-- The ledger itself (one row per month from the start date: rent due, paid,
-- still due) is worked out by the app from the tenancy's terms and these
-- rows, with the same rules as record_rent_payment below.
--
-- Part 2 rule (PROJECT_STATUS.md, 2026-12-04): this migration only adds (two
-- new tables, two notification types, new functions), because dev also
-- holds the TO-LET demo data. The clean-up query (Query B in
-- docs/testing/demo-setup.md) deletes rent_payments rows before tenancies.
-- The whole file is safe to run twice ("if not exists", "or replace",
-- "drop ... if exists").

-- 1. Payments and receipts ---------------------------------------------------------------

create table if not exists public.rent_payments (
  id uuid primary key default gen_random_uuid(),
  -- Receipts outlive nothing by accident: a tenancy with receipts cannot be
  -- deleted (clean-up deletes the receipts first).
  tenancy_id uuid not null references public.tenancies (id) on delete restrict,
  building_id uuid not null references public.buildings (id) on delete restrict,
  -- 1, 2, 3, ... per building, like the pages of a receipt book.
  receipt_no integer not null check (receipt_no >= 1),
  kind text not null check (kind in ('rent', 'advance')),
  -- The first day of the month the rent is for; empty for the advance.
  for_month date,
  amount integer not null check (amount between 1 and 10000000),
  paid_on date not null,
  method text not null check (method in ('cash', 'bkash', 'nagad', 'rocket', 'bank', 'other')),
  -- A transaction ID, cheque number or similar, as typed.
  reference text check (reference is null or char_length(reference) between 1 and 40),
  -- As written on the receipt at that moment (a receipt is never changed
  -- afterwards, even when a name or the building's name changes).
  landlord_name text not null default '' check (char_length(landlord_name) <= 80),
  received_by_name text not null default '' check (char_length(received_by_name) <= 80),
  tenant_name text not null default '' check (char_length(tenant_name) <= 80),
  building_name text not null check (char_length(building_name) between 1 and 80),
  unit_label text not null check (char_length(unit_label) between 1 and 40),
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- A wrong receipt is voided, never deleted.
  voided_at timestamptz,
  voided_by uuid references public.profiles (id) on delete set null,
  void_reason text,
  constraint rent_payments_receipt_no_key unique (building_id, receipt_no),
  constraint rent_payments_month_check check (
    (kind = 'rent' and for_month is not null and extract(day from for_month) = 1)
    or (kind = 'advance' and for_month is null)
  ),
  constraint rent_payments_void_check check (
    (voided_at is null and void_reason is null)
    or (voided_at is not null and void_reason is not null and char_length(void_reason) between 3 and 300)
  )
);

comment on table public.rent_payments is
  'H2: one rent or advance payment and its receipt (Section 13 of the Premises Rent Control Act 1991). Written only by record_rent_payment and void_rent_receipt; never deleted by the app.';

create index if not exists rent_payments_tenancy_idx on public.rent_payments (tenancy_id, created_at desc);
create index if not exists rent_payments_tenancy_month_idx on public.rent_payments (tenancy_id, kind, for_month);
create index if not exists rent_payments_recorded_by_idx on public.rent_payments (recorded_by);
create index if not exists rent_payments_voided_by_idx on public.rent_payments (voided_by);

-- The tenancies whose receipts the caller may read: as their tenant, or as
-- the landlord side (managed_listing_ids, H1's rule). Admins are not
-- included: receipts belong to the two sides only.
create or replace function public.rent_tenancy_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id from public.tenancies t where t.tenant_id = (select auth.uid())
  union
  select t.id from public.tenancies t where t.listing_id in (select public.managed_listing_ids());
$$;

revoke execute on function public.rent_tenancy_ids() from public, anon;
grant execute on function public.rent_tenancy_ids() to authenticated;

alter table public.rent_payments enable row level security;

drop policy if exists "tenants and landlords read rent payments" on public.rent_payments;
create policy "tenants and landlords read rent payments"
  on public.rent_payments for select to authenticated
  using (tenancy_id in (select public.rent_tenancy_ids()));

revoke all on public.rent_payments from anon;
revoke insert, update, delete on public.rent_payments from authenticated;

-- The last receipt number of each building. Not exposed through the API
-- (private schema, F9); only record_rent_payment uses it. Two payments in
-- the same building at once wait for each other on this row, so numbers
-- never repeat or skip.
create table if not exists private.rent_receipt_counters (
  building_id uuid primary key references public.buildings (id) on delete cascade,
  last_no integer not null check (last_no >= 1)
);

alter table private.rent_receipt_counters enable row level security;
revoke all on private.rent_receipt_counters from public, anon, authenticated;

-- 2. New notification types --------------------------------------------------------------
--   rent_received        the tenant: the landlord side recorded a payment (a new receipt)
--   rent_receipt_voided  the tenant: the landlord side voided a receipt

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
    'rent_received', 'rent_receipt_voided'
  )
);

-- 3. Helpers --------------------------------------------------------------------------------

-- Whether the caller is the tenancy's tenant or its landlord side (null for
-- anybody else). The tenant is checked first, as in tenancy_info (H1). Internal.
create or replace function public.rent_tenancy_side(p_tenancy_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when t.tenant_id = (select auth.uid()) then 'tenant'
    when t.listing_id in (select public.managed_listing_ids()) then 'landlord'
  end
  from public.tenancies t
  where t.id = p_tenancy_id;
$$;

revoke execute on function public.rent_tenancy_side(uuid) from public, anon, authenticated;

-- What has been paid (receipts that are not void) for one month's rent, or
-- for the advance when p_month is null. Internal.
create or replace function public.rent_paid(p_tenancy_id uuid, p_kind text, p_month date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(p.amount), 0)::integer
  from public.rent_payments p
  where p.tenancy_id = p_tenancy_id
    and p.kind = p_kind
    and p.for_month is not distinct from p_month
    and p.voided_at is null;
$$;

revoke execute on function public.rent_paid(uuid, text, date) from public, anon, authenticated;

-- 4. Recording a payment --------------------------------------------------------------------
-- The landlord side records rent for one month (from the tenancy's first
-- month up to next month while it is active, or up to its last month once
-- ended) or the advance agreed in the offer. The amount can be part of what
-- is still due, never more, so the ledger never shows a negative balance.
-- The day it was paid is today or earlier (and not long before the tenancy
-- began, to catch a mistyped year). Locks the tenancy (so two payments for
-- the same month cannot both pass the check), then the building's counter.
-- Returns the new receipt's id.

create or replace function public.record_rent_payment(
  p_tenancy_id uuid,
  p_kind text,
  p_for_month date,
  p_amount integer,
  p_paid_on date,
  p_method text,
  p_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_l public.listings%rowtype;
  v_unit public.units%rowtype;
  v_building public.buildings%rowtype;
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_ref text := nullif(regexp_replace(coalesce(p_reference, ''), '^\s+|\s+$', '', 'g'), '');
  v_month date;
  v_first date;
  v_last date;
  v_due integer;
  v_left integer;
  v_no integer;
  v_me text;
  v_landlord text;
  v_tenant text;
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
  if v_t.status not in ('active', 'ended') then
    raise exception 'tenancy_changed' using errcode = 'P0001';
  end if;

  if p_kind is null or p_kind not in ('rent', 'advance') then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('cash', 'bkash', 'nagad', 'rocket', 'bank', 'other') then
    raise exception 'payment_method_required' using errcode = '22023';
  end if;
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'invalid_reference' using errcode = '22023';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 10000000 then
    raise exception 'amount_invalid' using errcode = '22023';
  end if;
  if p_paid_on is null
    or p_paid_on > v_today
    or p_paid_on < least(v_t.start_date, (v_t.created_at at time zone 'Asia/Dhaka')::date) - 31
  then
    raise exception 'paid_date_invalid' using errcode = '22023';
  end if;

  if p_kind = 'rent' then
    v_month := p_for_month;
    v_first := date_trunc('month', v_t.start_date::timestamp)::date;
    v_last := case
      when v_t.status = 'ended' then date_trunc('month', v_t.ended_on::timestamp)::date
      else greatest((date_trunc('month', v_today::timestamp) + interval '1 month')::date, v_first)
    end;
    if v_month is null
      or extract(day from v_month) <> 1
      or v_month < v_first
      or v_month > v_last
    then
      raise exception 'month_invalid' using errcode = '22023';
    end if;
    v_due := v_t.monthly_rent;
    v_left := v_due - public.rent_paid(v_t.id, 'rent', v_month);
    if v_left <= 0 then
      raise exception 'month_paid' using errcode = 'P0001';
    end if;
  else
    v_month := null;
    v_due := v_t.advance_amount;
    v_left := v_due - public.rent_paid(v_t.id, 'advance', null);
    if v_due = 0 or v_left <= 0 then
      raise exception 'advance_paid' using errcode = 'P0001';
    end if;
  end if;
  if p_amount > v_left then
    raise exception 'amount_too_high' using errcode = '22023';
  end if;

  select * into v_l from public.listings where id = v_t.listing_id;
  select * into v_unit from public.units where id = v_t.unit_id;
  select * into v_building from public.buildings where id = v_unit.building_id;
  select left(coalesce(full_name, ''), 80) into v_me from public.profiles where id = v_uid;
  select left(coalesce(full_name, ''), 80) into v_tenant from public.profiles where id = v_t.tenant_id;
  -- The landlord named on the receipt: the owner a caretaker posts for (the
  -- name on the ad), otherwise the tenancy's landlord (the poster).
  if v_l.posted_as = 'caretaker' and nullif(trim(coalesce(v_l.owner_name, '')), '') is not null then
    v_landlord := left(trim(v_l.owner_name), 80);
  else
    select left(coalesce(full_name, ''), 80) into v_landlord from public.profiles where id = v_t.landlord_id;
  end if;

  -- The next page of the building's receipt book.
  insert into private.rent_receipt_counters as c (building_id, last_no)
  values (
    v_building.id,
    coalesce((select max(p.receipt_no) from public.rent_payments p where p.building_id = v_building.id), 0) + 1
  )
  on conflict (building_id) do update set last_no = c.last_no + 1
  returning last_no into v_no;

  insert into public.rent_payments (
    tenancy_id, building_id, receipt_no, kind, for_month, amount, paid_on, method, reference,
    landlord_name, received_by_name, tenant_name, building_name, unit_label, recorded_by
  ) values (
    v_t.id, v_building.id, v_no, p_kind, v_month, p_amount, p_paid_on, p_method, v_ref,
    coalesce(v_landlord, ''), coalesce(v_me, ''), coalesce(v_tenant, ''),
    left(v_building.name, 80), v_unit.label, v_uid
  )
  returning id into v_id;

  -- The tenant hears about it (F9: nobody is told about their own action).
  -- No free text: the reference stays on the receipt's page.
  if v_t.tenant_id is distinct from v_uid then
    perform public.add_notification(
      v_t.tenant_id, 'rent_received', v_t.request_id, v_t.listing_id,
      jsonb_build_object(
        'title', v_building.name,
        'listing_type', v_l.listing_type,
        'unit_label', v_unit.label,
        'member_name', v_me,
        'rent', p_amount,
        'kind', p_kind,
        'month', v_month,
        'receipt_no', v_no,
        'receipt_id', v_id,
        'tenancy_id', v_t.id
      )
    );
  end if;

  return v_id;
end;
$$;

revoke execute on function public.record_rent_payment(uuid, text, date, integer, date, text, text) from public, anon;
grant execute on function public.record_rent_payment(uuid, text, date, integer, date, text, text) to authenticated;

-- 5. Voiding a receipt ----------------------------------------------------------------------
-- A wrong receipt (wrong amount, month or method) is voided with a reason.
-- It stays in the book with its number, marked void, and its amount no
-- longer counts; the right payment is then recorded again as a new receipt.
-- The tenant is told (the reason is on the receipt's page, not in the
-- notification). Locks only the receipt.

create or replace function public.void_rent_receipt(p_receipt_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_p public.rent_payments%rowtype;
  v_t public.tenancies%rowtype;
  v_reason text := nullif(regexp_replace(coalesce(p_reason, ''), '^\s+|\s+$', '', 'g'), '');
  v_type public.listing_type;
  v_me text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  select * into v_p from public.rent_payments where id = p_receipt_id for update;
  if not found or public.rent_tenancy_side(v_p.tenancy_id) is distinct from 'landlord' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_p.voided_at is not null then
    raise exception 'receipt_changed' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'void_reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;

  update public.rent_payments
  set voided_at = now(), voided_by = v_uid, void_reason = v_reason
  where id = v_p.id;

  select * into v_t from public.tenancies where id = v_p.tenancy_id;
  if v_t.tenant_id is distinct from v_uid then
    select listing_type into v_type from public.listings where id = v_t.listing_id;
    select full_name into v_me from public.profiles where id = v_uid;
    perform public.add_notification(
      v_t.tenant_id, 'rent_receipt_voided', v_t.request_id, v_t.listing_id,
      jsonb_build_object(
        'title', v_p.building_name,
        'listing_type', v_type,
        'unit_label', v_p.unit_label,
        'member_name', v_me,
        'rent', v_p.amount,
        'kind', v_p.kind,
        'month', v_p.for_month,
        'receipt_no', v_p.receipt_no,
        'receipt_id', v_p.id,
        'tenancy_id', v_t.id
      )
    );
  end if;
end;
$$;

revoke execute on function public.void_rent_receipt(uuid, text) from public, anon;
grant execute on function public.void_rent_receipt(uuid, text) to authenticated;

-- 6. Read functions -------------------------------------------------------------------------
-- security definer, for the tenancy's two sides only (no rows for anybody
-- else, admins included, as for the tenancy page).

-- Every receipt of one tenancy, newest first (the ledger and its list of
-- receipts, on the tenancy page and on My home).
create or replace function public.tenancy_rent_payments(p_tenancy_id uuid)
returns table (
  id uuid,
  receipt_no integer,
  kind text,
  for_month date,
  amount integer,
  paid_on date,
  method text,
  reference text,
  received_by_name text,
  created_at timestamptz,
  voided_at timestamptz,
  void_reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.receipt_no, p.kind, p.for_month, p.amount, p.paid_on, p.method, p.reference,
    p.received_by_name, p.created_at, p.voided_at, p.void_reason
  from public.rent_payments p
  where p.tenancy_id = p_tenancy_id
    -- Checked once (an uncorrelated subquery), not once per row.
    and (select public.rent_tenancy_side(p_tenancy_id)) is not null
  order by p.created_at desc, p.receipt_no desc
  limit 1000;
$$;

revoke execute on function public.tenancy_rent_payments(uuid) from public, anon;
grant execute on function public.tenancy_rent_payments(uuid) to authenticated;

-- One receipt's page (print-ready), for the tenant or the landlord side.
-- The address comes from the building as it is now; the names, building and
-- unit as written on the receipt.
create or replace function public.rent_receipt_info(p_receipt_id uuid)
returns table (
  id uuid,
  receipt_no integer,
  kind text,
  for_month date,
  amount integer,
  paid_on date,
  method text,
  reference text,
  landlord_name text,
  received_by_name text,
  tenant_name text,
  building_name text,
  unit_label text,
  created_at timestamptz,
  voided_at timestamptz,
  void_reason text,
  voided_by_name text,
  my_side text,
  tenancy_id uuid,
  request_id uuid,
  tenancy_status public.tenancy_status,
  monthly_rent integer,
  listing_type public.listing_type,
  posted_as public.posted_as,
  area_id integer,
  floor_no smallint,
  house_no text,
  road_address text,
  can_void boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with x as (
    select p.*, public.rent_tenancy_side(p.tenancy_id) as side,
      exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_banned) as me_banned
    from public.rent_payments p
    where p.id = p_receipt_id
  )
  select
    x.id, x.receipt_no, x.kind, x.for_month, x.amount, x.paid_on, x.method, x.reference,
    x.landlord_name, x.received_by_name, x.tenant_name, x.building_name, x.unit_label,
    x.created_at, x.voided_at, x.void_reason, voider.full_name,
    x.side, t.id, t.request_id, t.status, t.monthly_rent,
    l.listing_type, l.posted_as, b.area_id, u.floor_no, bp.house_no, bp.road_address,
    x.side = 'landlord' and x.voided_at is null and not x.me_banned
  from x
  join public.tenancies t on t.id = x.tenancy_id
  join public.listings l on l.id = t.listing_id
  join public.units u on u.id = t.unit_id
  join public.buildings b on b.id = x.building_id
  left join public.building_private bp on bp.building_id = b.id
  left join public.profiles voider on voider.id = x.voided_by
  where x.side is not null;
$$;

revoke execute on function public.rent_receipt_info(uuid) from public, anon;
grant execute on function public.rent_receipt_info(uuid) to authenticated;
