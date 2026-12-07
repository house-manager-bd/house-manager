-- H4: monthly bills and dues (House Manage, Part 2; plan section 1.11).
-- 1. Bills on a month next to the rent: electricity (when postpaid), gas,
--    water, service charge and other charges, plus a discount line for a part
--    first month or a waived month. The month's total (rent + bills -
--    discounts) is what is due, and a rent payment for that month (H2's
--    receipt) covers the whole total. Lines are never deleted: a wrong one is
--    removed with who and when kept.
-- 2. A rent change from a month on (the new monthly rent counts from that
--    month), and an agreed due day per tenancy (day 1 to 28 of the same month
--    or of the next month; without one, the Act's 15th of the next month).
-- 3. Each new receipt keeps the month's lines, total and what was paid before
--    it, so a receipt always says what it covered, even if a bill changes
--    later.
-- 4. A due reminder to the tenant through the scheduled job, on the due day
--    (or up to 3 days later if the job did not run), once per month, only
--    when something is still due. It runs only when the switch
--    private.app_switches 'rent_due_reminders' is on (off after this
--    migration; see below).
-- 5. The tenant is told when bills, the rent or the due day change
--    (rent_dues_changed) and on the due day (rent_due_reminder).
-- The collection summary per building (collected, still due, occupied and
-- vacant units) is worked out by the app from these rows, with
-- managed_rent_buildings() for the unit counts.
--
-- Part 2 rules (PROJECT_STATUS.md): this migration only adds (new tables,
-- columns, functions, two notification types), and since 2026-12-07 it must
-- also leave the live site's code on main working, because it runs on dev for
-- testing before H4 is merged:
-- - record_rent_payment keeps its arguments, errors and receipts. It is the
--   only existing function whose result can change: a month's due is now the
--   month's total. With no H4 rows the total is the tenancy's rent, exactly
--   as in H2.
-- - private.run_scheduled_jobs gives the same results as in F11, plus
--   rent_due_reminded. The reminders run only when the switch is on, which is
--   turned on after the merge (H4.md), because a deployment without H4 cannot
--   show the new notification types.
-- - The new tables go with their tenancy (on delete cascade), so main's
--   clean-up query (Query B in docs/testing/demo-setup.md) still works.
-- The whole file is safe to run twice.

-- 1. Bills and discounts on a month ------------------------------------------------------

create table if not exists public.rent_charges (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies (id) on delete cascade,
  -- The first day of the month the bill is collected with.
  for_month date not null check (extract(day from for_month) = 1),
  kind text not null check (kind in ('electricity', 'gas', 'water', 'service_charge', 'other', 'discount')),
  -- What it is, as typed: needed for "other" and "discount" (for example
  -- "Lift repair share" or "Part first month").
  label text check (label is null or char_length(label) between 2 and 60),
  -- Always positive; a discount is taken off the month's total.
  amount integer not null check (amount between 1 and 10000000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- A wrong line is removed, not deleted.
  removed_at timestamptz,
  removed_by uuid references public.profiles (id) on delete set null,
  constraint rent_charges_label_needed_check check (kind not in ('other', 'discount') or label is not null),
  constraint rent_charges_removed_by_check check (removed_at is not null or removed_by is null)
);

comment on table public.rent_charges is
  'H4: a bill (electricity, gas, water, service charge, other) or a discount on one month of a tenancy. Written only by add_rent_charges and remove_rent_charge.';

create index if not exists rent_charges_month_idx on public.rent_charges (tenancy_id, for_month) where removed_at is null;
create index if not exists rent_charges_created_by_idx on public.rent_charges (created_by);
create index if not exists rent_charges_removed_by_idx on public.rent_charges (removed_by);

-- A new monthly rent from a month on (the latest change at or before a month
-- counts; before the first change, the tenancy's own rent from the offer).
create table if not exists public.rent_changes (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies (id) on delete cascade,
  from_month date not null check (extract(day from from_month) = 1),
  monthly_rent integer not null check (monthly_rent between 500 and 10000000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint rent_changes_month_key unique (tenancy_id, from_month)
);

comment on table public.rent_changes is
  'H4: a new monthly rent from a month on. Written only by set_rent_change.';

create index if not exists rent_changes_created_by_idx on public.rent_changes (created_by);

-- The agreed due day: rent and bills for a month are due by day due_day of
-- the same month, or of the next month when next_month. No row: the Act's
-- 15th of the next month (Section 18).
create table if not exists public.rent_due_days (
  tenancy_id uuid primary key references public.tenancies (id) on delete cascade,
  due_day smallint not null check (due_day between 1 and 28),
  next_month boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.rent_due_days is
  'H4: the due day agreed for a tenancy. Written only by set_rent_due_day.';

create index if not exists rent_due_days_updated_by_idx on public.rent_due_days (updated_by);

-- The tenancy's two sides read all three (the same rule as receipts, H2);
-- admins and everybody else read nothing. No direct writes.
alter table public.rent_charges enable row level security;
alter table public.rent_changes enable row level security;
alter table public.rent_due_days enable row level security;

drop policy if exists "tenants and landlords read rent charges" on public.rent_charges;
create policy "tenants and landlords read rent charges"
  on public.rent_charges for select to authenticated
  using (tenancy_id in (select public.rent_tenancy_ids()));

drop policy if exists "tenants and landlords read rent changes" on public.rent_changes;
create policy "tenants and landlords read rent changes"
  on public.rent_changes for select to authenticated
  using (tenancy_id in (select public.rent_tenancy_ids()));

drop policy if exists "tenants and landlords read due days" on public.rent_due_days;
create policy "tenants and landlords read due days"
  on public.rent_due_days for select to authenticated
  using (tenancy_id in (select public.rent_tenancy_ids()));

revoke all on public.rent_charges, public.rent_changes, public.rent_due_days from anon;
revoke insert, update, delete on public.rent_charges, public.rent_changes, public.rent_due_days from authenticated;
grant select on public.rent_charges, public.rent_changes, public.rent_due_days to authenticated;

-- 2. What each receipt covered ------------------------------------------------------------
-- Written by record_rent_payment for rent receipts: the month's lines (rent
-- first, then bills and discounts, as {kind, label, amount}), its total, and
-- what had been paid for that month before this receipt. Empty on H2's
-- receipts and on advance receipts.

alter table public.rent_payments
  add column if not exists month_total integer,
  add column if not exists paid_before integer,
  add column if not exists month_lines jsonb;

alter table public.rent_payments drop constraint if exists rent_payments_breakdown_check;
alter table public.rent_payments add constraint rent_payments_breakdown_check check (
  (month_total is null and paid_before is null and month_lines is null)
  or (
    kind = 'rent' and month_total >= 0 and paid_before >= 0
    and month_lines is not null and jsonb_typeof(month_lines) = 'array'
  )
);

-- 3. The reminder switch and the reminders sent -------------------------------------------
-- Not exposed through the API (private schema, F9).

create table if not exists private.app_switches (
  name text primary key check (name ~ '^[a-z_]{3,40}$'),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table private.app_switches enable row level security;
revoke all on private.app_switches from public, anon, authenticated;

-- Off until H4's code is live (H4.md turns it on for testing with Cron off,
-- and after the merge). Running this file again never changes it.
insert into private.app_switches (name, enabled) values ('rent_due_reminders', false)
on conflict (name) do nothing;

create table if not exists private.rent_due_reminders (
  tenancy_id uuid not null references public.tenancies (id) on delete cascade,
  for_month date not null,
  sent_at timestamptz not null default now(),
  primary key (tenancy_id, for_month)
);

alter table private.rent_due_reminders enable row level security;
revoke all on private.rent_due_reminders from public, anon, authenticated;

-- 4. New notification types ---------------------------------------------------------------
--   rent_dues_changed  the tenant: the landlord side added or removed bills, changed the
--                      rent or the due day (data.change: bills_added, bill_removed,
--                      rent_changed, due_day)
--   rent_due_reminder  the tenant: a month's rent and bills are due and not fully paid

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
    'rent_dues_changed', 'rent_due_reminder'
  )
);

-- 5. Helpers (internal) ---------------------------------------------------------------------

-- The monthly rent for one month: the latest change from that month or
-- before, otherwise the tenancy's rent.
create or replace function public.rent_for_month(p_tenancy_id uuid, p_month date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select c.monthly_rent from public.rent_changes c
      where c.tenancy_id = p_tenancy_id and c.from_month <= p_month
      order by c.from_month desc limit 1),
    (select t.monthly_rent from public.tenancies t where t.id = p_tenancy_id)
  );
$$;

revoke execute on function public.rent_for_month(uuid, date) from public, anon, authenticated;

-- A month's total: its rent, plus its bills, less its discounts (never below
-- zero). Without bills, discounts or rent changes this is the tenancy's
-- rent, as in H2.
create or replace function public.rent_month_due(p_tenancy_id uuid, p_month date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    public.rent_for_month(p_tenancy_id, p_month)
    + coalesce((
        select sum(case when c.kind = 'discount' then -c.amount else c.amount end)
        from public.rent_charges c
        where c.tenancy_id = p_tenancy_id and c.for_month = p_month and c.removed_at is null
      ), 0),
    0
  )::integer;
$$;

revoke execute on function public.rent_month_due(uuid, date) from public, anon, authenticated;

-- A month's lines as written onto a receipt: the rent first, then the bills
-- in a fixed order, then the discounts.
create or replace function public.rent_month_lines(p_tenancy_id uuid, p_month date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_array(jsonb_build_object('kind', 'rent', 'label', null, 'amount', public.rent_for_month(p_tenancy_id, p_month)))
    || coalesce((
      select jsonb_agg(
        jsonb_build_object('kind', c.kind, 'label', c.label, 'amount', c.amount)
        order by array_position(array['electricity', 'gas', 'water', 'service_charge', 'other', 'discount'], c.kind), c.created_at, c.id
      )
      from public.rent_charges c
      where c.tenancy_id = p_tenancy_id and c.for_month = p_month and c.removed_at is null
    ), '[]'::jsonb);
$$;

revoke execute on function public.rent_month_lines(uuid, date) from public, anon, authenticated;

-- The day a month's rent and bills are due by: the agreed day, otherwise
-- the 15th of the next month (Section 18 of the Act).
create or replace function public.rent_due_by(p_tenancy_id uuid, p_month date)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (p_month + case when d.next_month then interval '1 month' else interval '0 days' end
              + make_interval(days => d.due_day - 1))::date
      from public.rent_due_days d where d.tenancy_id = p_tenancy_id),
    (p_month + interval '1 month' + interval '14 days')::date
  );
$$;

revoke execute on function public.rent_due_by(uuid, date) from public, anon, authenticated;

-- The months bills and payments can be written for: from the first month up
-- to next month while the tenancy is active (or its first month, when it
-- starts later), up to its last month once ended (the same rule as H2).
create or replace function public.rent_month_allowed(p_t public.tenancies, p_month date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_month is not null
    and extract(day from p_month) = 1
    and p_month >= date_trunc('month', p_t.start_date::timestamp)::date
    and p_month <= case
      when p_t.status = 'ended' then date_trunc('month', p_t.ended_on::timestamp)::date
      else greatest(
        (date_trunc('month', (now() at time zone 'Asia/Dhaka')::date::timestamp) + interval '1 month')::date,
        date_trunc('month', p_t.start_date::timestamp)::date
      )
    end;
$$;

revoke execute on function public.rent_month_allowed(public.tenancies, date) from public, anon, authenticated;

-- What the tenant's notification about a change carries (no free text, F9).
create or replace function public.rent_notice_data(p_t public.tenancies, p_me uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', b.name,
    'listing_type', l.listing_type,
    'unit_label', u.label,
    'member_name', (select p.full_name from public.profiles p where p.id = p_me),
    'tenancy_id', p_t.id
  )
  from public.units u
  join public.buildings b on b.id = u.building_id
  join public.listings l on l.id = p_t.listing_id
  where u.id = p_t.unit_id;
$$;

revoke execute on function public.rent_notice_data(public.tenancies, uuid) from public, anon, authenticated;

-- 6. Recording a payment (H2, now with the month's total) --------------------------------
-- The same arguments, checks, errors, numbering and notification as in H2.
-- What changed: rent for a month may be paid up to the month's total (rent +
-- bills - discounts, from the month's rent change if there is one), and the
-- receipt keeps the month's lines, total and what was paid before it.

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
  v_paid integer;
  v_left integer;
  v_lines jsonb;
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
    -- H4: the month's total (the tenancy's rent when it has no bills).
    v_due := public.rent_month_due(v_t.id, v_month);
    v_paid := public.rent_paid(v_t.id, 'rent', v_month);
    v_left := v_due - v_paid;
    if v_left <= 0 then
      raise exception 'month_paid' using errcode = 'P0001';
    end if;
    v_lines := public.rent_month_lines(v_t.id, v_month);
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
    landlord_name, received_by_name, tenant_name, building_name, unit_label, recorded_by,
    month_total, paid_before, month_lines
  ) values (
    v_t.id, v_building.id, v_no, p_kind, v_month, p_amount, p_paid_on, p_method, v_ref,
    coalesce(v_landlord, ''), coalesce(v_me, ''), coalesce(v_tenant, ''),
    left(v_building.name, 80), v_unit.label, v_uid,
    case when p_kind = 'rent' then v_due end,
    case when p_kind = 'rent' then v_paid end,
    v_lines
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

-- 7. Adding and removing bills ------------------------------------------------------------
-- The landlord side (the same people as in H2) adds up to 6 lines to one
-- month at a time (a month holds up to 12), for the months a payment could
-- be recorded for. A discount can never bring the month's total below what
-- has already been paid for it. The tenant is told once per call, with the
-- month's new total (never the labels). Locks the tenancy first, like
-- record_rent_payment, so a bill and a payment for the same month never pass
-- their checks at the same time.

create or replace function public.add_rent_charges(p_tenancy_id uuid, p_for_month date, p_lines jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_line jsonb;
  v_kind text;
  v_label text;
  v_amount integer;
  v_count integer := 0;
  v_total integer;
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
  if not public.rent_month_allowed(v_t, p_for_month) then
    raise exception 'month_invalid' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
    or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 6
  then
    raise exception 'invalid_values' using errcode = '22023';
  end if;
  if (select count(*) from public.rent_charges c
      where c.tenancy_id = v_t.id and c.for_month = p_for_month and c.removed_at is null)
     + jsonb_array_length(p_lines) > 12
  then
    raise exception 'charge_limit' using errcode = 'P0001';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'invalid_values' using errcode = '22023';
    end if;
    v_kind := v_line ->> 'kind';
    if v_kind is null or v_kind not in ('electricity', 'gas', 'water', 'service_charge', 'other', 'discount') then
      raise exception 'invalid_values' using errcode = '22023';
    end if;
    v_label := nullif(regexp_replace(coalesce(v_line ->> 'label', ''), '^\s+|\s+$', '', 'g'), '');
    if v_kind in ('other', 'discount') and (v_label is null or char_length(v_label) < 2) then
      raise exception 'charge_label_required' using errcode = '22023';
    end if;
    if v_label is not null and char_length(v_label) > 60 then
      raise exception 'invalid_note' using errcode = '22023';
    end if;
    if coalesce(v_line ->> 'amount', '') !~ '^[0-9]{1,8}$' then
      raise exception 'amount_invalid' using errcode = '22023';
    end if;
    v_amount := (v_line ->> 'amount')::integer;
    if v_amount < 1 or v_amount > 10000000 then
      raise exception 'amount_invalid' using errcode = '22023';
    end if;
    insert into public.rent_charges (tenancy_id, for_month, kind, label, amount, created_by)
    values (v_t.id, p_for_month, v_kind,
      -- A bill's own name is enough; a typed name is kept only where it is needed.
      case when v_kind in ('other', 'discount') then v_label end,
      v_amount, v_uid);
    v_count := v_count + 1;
  end loop;

  v_total := public.rent_month_due(v_t.id, p_for_month);
  if v_total < public.rent_paid(v_t.id, 'rent', p_for_month) then
    raise exception 'charge_below_paid' using errcode = 'P0001';
  end if;

  if v_t.tenant_id is distinct from v_uid then
    perform public.add_notification(
      v_t.tenant_id, 'rent_dues_changed', v_t.request_id, v_t.listing_id,
      public.rent_notice_data(v_t, v_uid) || jsonb_build_object(
        'change', 'bills_added', 'month', p_for_month, 'rent', v_total, 'count', v_count
      )
    );
  end if;
  return v_count;
end;
$$;

revoke execute on function public.add_rent_charges(uuid, date, jsonb) from public, anon;
grant execute on function public.add_rent_charges(uuid, date, jsonb) to authenticated;

-- A wrong line is removed (kept with who removed it and when). Not when the
-- month's total would fall below what has been paid for it (void the
-- receipt first). The tenant is told.
create or replace function public.remove_rent_charge(p_charge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_c public.rent_charges%rowtype;
  v_t public.tenancies%rowtype;
  v_total integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  select * into v_c from public.rent_charges where id = p_charge_id;
  if not found or public.rent_tenancy_side(v_c.tenancy_id) is distinct from 'landlord' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The tenancy first, then the line (the same order as adding).
  select * into v_t from public.tenancies where id = v_c.tenancy_id for update;
  select * into v_c from public.rent_charges where id = p_charge_id for update;
  if v_c.removed_at is not null then
    raise exception 'charge_changed' using errcode = 'P0001';
  end if;
  if v_t.status not in ('active', 'ended') then
    raise exception 'tenancy_changed' using errcode = 'P0001';
  end if;

  update public.rent_charges set removed_at = now(), removed_by = v_uid where id = v_c.id;

  v_total := public.rent_month_due(v_t.id, v_c.for_month);
  if v_total < public.rent_paid(v_t.id, 'rent', v_c.for_month) then
    raise exception 'charge_below_paid' using errcode = 'P0001';
  end if;

  if v_t.tenant_id is distinct from v_uid then
    perform public.add_notification(
      v_t.tenant_id, 'rent_dues_changed', v_t.request_id, v_t.listing_id,
      public.rent_notice_data(v_t, v_uid) || jsonb_build_object(
        'change', 'bill_removed', 'month', v_c.for_month, 'rent', v_total
      )
    );
  end if;
end;
$$;

revoke execute on function public.remove_rent_charge(uuid) from public, anon;
grant execute on function public.remove_rent_charge(uuid) to authenticated;

-- 8. A rent change and the due day ------------------------------------------------------
-- A new monthly rent from this month or a later one (up to 12 months
-- ahead), never for the first month (that is the offer's rent) and never for
-- a month that already has rent paid (nor any month after it), so a receipt
-- never ends up covering more than its month's total. Setting the same month
-- again replaces it; setting the rent the month before has removes the change.
-- Active tenancies only. The tenant is told.

create or replace function public.set_rent_change(p_tenancy_id uuid, p_from_month date, p_monthly_rent integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_current date := date_trunc('month', (now() at time zone 'Asia/Dhaka')::date::timestamp)::date;
  v_first date;
  v_before integer;
  v_old integer;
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
    or p_from_month < v_current
    or p_from_month > (v_current + interval '12 months')::date
  then
    raise exception 'month_invalid' using errcode = '22023';
  end if;
  if p_monthly_rent is null or p_monthly_rent < 500 or p_monthly_rent > 10000000 then
    raise exception 'rent_invalid' using errcode = '22023';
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
  if p_monthly_rent = v_before then
    -- Back to the rent before: the change is not needed any more.
    delete from public.rent_changes where tenancy_id = v_t.id and from_month = p_from_month;
  else
    insert into public.rent_changes (tenancy_id, from_month, monthly_rent, created_by)
    values (v_t.id, p_from_month, p_monthly_rent, v_uid)
    on conflict (tenancy_id, from_month) do update
      set monthly_rent = excluded.monthly_rent, created_by = excluded.created_by, created_at = now();
  end if;

  if v_t.tenant_id is distinct from v_uid then
    perform public.add_notification(
      v_t.tenant_id, 'rent_dues_changed', v_t.request_id, v_t.listing_id,
      public.rent_notice_data(v_t, v_uid) || jsonb_build_object(
        'change', 'rent_changed', 'month', p_from_month, 'rent', p_monthly_rent
      )
    );
  end if;
end;
$$;

revoke execute on function public.set_rent_change(uuid, date, integer) from public, anon;
grant execute on function public.set_rent_change(uuid, date, integer) to authenticated;

-- The agreed due day (1 to 28, of the same month or of the next month), or
-- null for the Act's 15th of the next month. Active tenancies only. Nothing
-- happens (and nobody is told) when it does not change.
create or replace function public.set_rent_due_day(p_tenancy_id uuid, p_due_day integer, p_next_month boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_old public.rent_due_days%rowtype;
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
  if p_due_day is not null and (p_due_day < 1 or p_due_day > 28 or p_next_month is null) then
    raise exception 'due_day_invalid' using errcode = '22023';
  end if;

  select * into v_old from public.rent_due_days where tenancy_id = v_t.id;
  if p_due_day is null then
    if v_old.tenancy_id is null then
      return;
    end if;
    delete from public.rent_due_days where tenancy_id = v_t.id;
  else
    if v_old.tenancy_id is not null and v_old.due_day = p_due_day and v_old.next_month = p_next_month then
      return;
    end if;
    insert into public.rent_due_days (tenancy_id, due_day, next_month, updated_by)
    values (v_t.id, p_due_day, p_next_month, v_uid)
    on conflict (tenancy_id) do update
      set due_day = excluded.due_day, next_month = excluded.next_month,
          updated_by = excluded.updated_by, updated_at = now();
  end if;

  if v_t.tenant_id is distinct from v_uid then
    perform public.add_notification(
      v_t.tenant_id, 'rent_dues_changed', v_t.request_id, v_t.listing_id,
      public.rent_notice_data(v_t, v_uid) || jsonb_build_object(
        'change', 'due_day', 'due_day', p_due_day, 'next_month', coalesce(p_next_month, false)
      )
    );
  end if;
end;
$$;

revoke execute on function public.set_rent_due_day(uuid, integer, boolean) from public, anon;
grant execute on function public.set_rent_due_day(uuid, integer, boolean) to authenticated;

-- 9. Read function for the collection summary -------------------------------------------
-- The buildings the member owns, manages or added (the same buildings as
-- managed_listing_ids), with how many units are occupied and free. A
-- subletting tenant's tenancies come from someone else's building, which is
-- not listed here (the page shows them without unit counts).

create or replace function public.managed_rent_buildings()
returns table (
  building_id uuid,
  building_name text,
  area_id integer,
  units_total integer,
  units_occupied integer,
  units_free integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.name, b.area_id,
    count(u.id)::integer,
    count(u.id) filter (where u.status = 'occupied')::integer,
    count(u.id) filter (where u.status in ('vacant', 'listed'))::integer
  from public.buildings b
  left join public.units u on u.building_id = b.id
  where b.id in (
    select m.building_id from public.building_managers m where m.user_id = (select auth.uid())
    union
    select x.id from public.buildings x where x.created_by = (select auth.uid())
  )
  group by b.id
  order by b.created_at, b.id
  limit 200;
$$;

revoke execute on function public.managed_rent_buildings() from public, anon;
grant execute on function public.managed_rent_buildings() to authenticated;

-- 10. The due reminder and the scheduled job -----------------------------------------------
-- For every active tenancy: last month and this month, when the month's due
-- day is today or up to 3 days ago (the job may not have run on the day), and
-- something is still due. Once per tenancy and month. Returns how many
-- tenants were reminded.

create or replace function public.remind_rent_due()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_current date := date_trunc('month', (now() at time zone 'Asia/Dhaka')::date::timestamp)::date;
  v_r record;
  v_month date;
  v_due_by date;
  v_left integer;
  v_count integer := 0;
begin
  for v_r in
    select t.id, t.tenant_id, t.request_id, t.listing_id, t.start_date, u.label, b.name, l.listing_type
    from public.tenancies t
    join public.units u on u.id = t.unit_id
    join public.buildings b on b.id = u.building_id
    join public.listings l on l.id = t.listing_id
    where t.status = 'active'
      and t.start_date < (v_current + interval '1 month')::date
  loop
    for v_month in
      select m::date from generate_series(
        greatest(date_trunc('month', v_r.start_date::timestamp), (v_current - interval '1 month')::timestamp),
        v_current::timestamp,
        interval '1 month'
      ) m
    loop
      v_due_by := public.rent_due_by(v_r.id, v_month);
      continue when v_due_by > v_today or v_due_by < v_today - 3;
      v_left := public.rent_month_due(v_r.id, v_month) - public.rent_paid(v_r.id, 'rent', v_month);
      continue when v_left <= 0;
      insert into private.rent_due_reminders (tenancy_id, for_month) values (v_r.id, v_month)
      on conflict do nothing;
      continue when not found;
      perform public.add_notification(
        v_r.tenant_id, 'rent_due_reminder', v_r.request_id, v_r.listing_id,
        jsonb_build_object(
          'title', v_r.name,
          'listing_type', v_r.listing_type,
          'unit_label', v_r.label,
          'month', v_month,
          'rent', v_left,
          'due_by', v_due_by,
          'tenancy_id', v_r.id
        )
      );
      v_count := v_count + 1;
    end loop;
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.remind_rent_due() from public, anon, authenticated;

-- F11's job, with the rent due reminders when the switch is on. Every other
-- part and result is the same as in F11.
create or replace function private.run_scheduled_jobs(p_request_emails boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offers integer;
  v_requests integer;
  v_ads integer;
  v_reminded integer;
  v_visits integer;
  v_rent integer := 0;
  v_notifications integer;
  v_emails integer;
  v_slots integer;
  v_asked boolean := false;
begin
  v_offers := public.expire_offers(null);
  v_requests := public.expire_stale_requests();
  v_ads := public.expire_listings();
  v_reminded := public.remind_expiring_listings();
  v_visits := public.remind_viewings();
  -- H4: off until H4's code is live (a deployment without H4 cannot show the reminders).
  if exists (select 1 from private.app_switches s where s.name = 'rent_due_reminders' and s.enabled) then
    v_rent := public.remind_rent_due();
  end if;

  -- Read notifications older than 90 days (their email rows go with them),
  -- and finished email rows older than 30 days (the notification stays).
  delete from public.notifications where read_at < now() - interval '90 days';
  get diagnostics v_notifications = row_count;
  delete from public.notification_emails
  where status in ('sent', 'skipped', 'failed') and created_at < now() - interval '30 days';
  get diagnostics v_emails = row_count;
  delete from public.viewing_slots
  where (booked_request_id is null and ends_at < now() - interval '1 day')
     or ends_at < now() - interval '90 days';
  get diagnostics v_slots = row_count;

  if p_request_emails then
    v_asked := private.request_email_delivery();
  end if;

  return jsonb_build_object(
    'offers_expired', v_offers,
    'requests_expired', v_requests,
    'ads_expired', v_ads,
    'ads_reminded', v_reminded,
    'viewings_reminded', v_visits,
    'rent_due_reminded', v_rent,
    'notifications_deleted', v_notifications,
    'emails_deleted', v_emails,
    'viewing_slots_deleted', v_slots,
    'email_delivery_requested', v_asked
  );
end;
$$;

revoke execute on function private.run_scheduled_jobs(boolean) from public, anon, authenticated;
