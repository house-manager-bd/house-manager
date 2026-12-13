-- H5: the DMP tenant form and the rental agreement (House Manage, Part 2;
-- plan section 1.11).
-- 1. The tenant of an active tenancy fills in the rest of the Dhaka
--    Metropolitan Police tenant registration form ("ভাড়াটিয়া নিবন্ধন ফরম",
--    the form on dmp.gov.bd, important forms): father's name, date of birth,
--    marital status, religion and education, occupation and workplace,
--    email, an emergency contact, the people who live with them, a domestic
--    worker and a driver, the previous landlord and why they left. What the
--    app already knows (name, mobile, the F8 photo, NID and permanent
--    address, the unit's address, the landlord and the move-in date) is not
--    asked again. One form per tenancy; the tenant can correct it while the
--    tenancy is active.
-- 2. The landlord side prepares the rental agreement from
--    bari-bhara-agreement-template.md: the term in months, the three notice
--    periods (left blank on the template on purpose, so the landlord types
--    them or they print as blank lines), who pays which utility, the
--    service charge, the furniture handed over and any other terms. Rent,
--    advance, start date, due day (H4) and both parties come from the
--    tenancy. One agreement per tenancy; it can be changed while active.
-- 3. The first party's own details for the agreement (father's name, NID,
--    address) are saved once per member, NID encrypted by the app server
--    like the tenant's (F8), and used only when that member posted the ad as
--    owner or subletting tenant. A caretaker's ad names the owner, who is
--    not on the platform, so those lines stay blank for writing by hand.
-- 4. Both sides read both papers through tenancy_papers() and print them
--    from their pages (the browser's print window, as H2's receipts).
-- 5. The landlord side is told when the tenant fills in or changes the form,
--    and the tenant when the agreement is prepared or changed
--    (tenancy_papers). Neither carries any of the typed details.
-- Not stored: a passport number, and the NID numbers of the domestic worker
-- and the driver (they are not members and did not consent): the printed
-- form leaves those boxes blank for writing by hand.
--
-- Part 2 rules (PROJECT_STATUS.md): this migration only adds (three tables,
-- one notification type, new functions), and it leaves the live site's code
-- on main working when it runs on dev before H5 is merged: no existing
-- function changes, and the new tables go with their tenancy or member (on
-- delete cascade), so main's clean-up query (Query B in
-- docs/testing/demo-setup.md) still works. The whole file is safe to run
-- twice.

-- 1. The DMP form ------------------------------------------------------------------------

create table if not exists public.tenant_dmp_forms (
  tenancy_id uuid primary key references public.tenancies (id) on delete cascade,
  tenant_id uuid not null references public.profiles (id) on delete cascade,
  father_name text not null check (char_length(father_name) between 2 and 80),
  birth_date date not null check (birth_date >= date '1900-01-01'),
  marital_status text not null check (marital_status in ('single', 'married', 'widowed', 'divorced')),
  -- Optional: an empty box prints as a blank line.
  religion text check (religion is null or religion in ('islam', 'hinduism', 'buddhism', 'christianity', 'other')),
  education text check (education is null or char_length(education) between 2 and 80),
  occupation text not null check (char_length(occupation) between 2 and 80),
  -- The institution and the workplace's address, as one line on the form.
  workplace text check (workplace is null or char_length(workplace) between 2 and 200),
  email text check (email is null or (char_length(email) <= 120 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  emergency_name text not null check (char_length(emergency_name) between 2 and 80),
  emergency_relation text not null check (char_length(emergency_relation) between 2 and 40),
  emergency_phone text not null check (emergency_phone ~ '^\+8801[3-9][0-9]{8}$'),
  emergency_address text not null check (char_length(emergency_address) between 5 and 200),
  -- The family or mess members who live with the tenant:
  -- [{ "name": text, "age": 0 to 120, "occupation": text or null, "phone": +8801... or null }]
  members jsonb not null default '[]'::jsonb
    check (jsonb_typeof(members) = 'array' and jsonb_array_length(members) <= 15),
  worker_name text check (worker_name is null or char_length(worker_name) between 2 and 80),
  worker_phone text check (worker_phone is null or worker_phone ~ '^\+8801[3-9][0-9]{8}$'),
  worker_address text check (worker_address is null or char_length(worker_address) between 5 and 200),
  driver_name text check (driver_name is null or char_length(driver_name) between 2 and 80),
  driver_phone text check (driver_phone is null or driver_phone ~ '^\+8801[3-9][0-9]{8}$'),
  driver_address text check (driver_address is null or char_length(driver_address) between 5 and 200),
  prev_landlord_name text check (prev_landlord_name is null or char_length(prev_landlord_name) between 2 and 80),
  prev_landlord_phone text check (prev_landlord_phone is null or prev_landlord_phone ~ '^\+8801[3-9][0-9]{8}$'),
  -- The previous home's address (the form's "ঠিকানা" under the previous landlord).
  prev_address text check (prev_address is null or char_length(prev_address) between 5 and 200),
  leave_reason text check (leave_reason is null or char_length(leave_reason) between 2 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_dmp_forms_worker_check
    check (worker_name is not null or (worker_phone is null and worker_address is null)),
  constraint tenant_dmp_forms_driver_check
    check (driver_name is not null or (driver_phone is null and driver_address is null))
);

comment on table public.tenant_dmp_forms is
  'H5: the rest of the DMP tenant registration form, filled in by the tenant. Read by the tenancy''s two sides (not admins); written only by save_dmp_form.';

create index if not exists tenant_dmp_forms_tenant_idx on public.tenant_dmp_forms (tenant_id);

drop trigger if exists tenant_dmp_forms_set_updated_at on public.tenant_dmp_forms;
create trigger tenant_dmp_forms_set_updated_at
  before update on public.tenant_dmp_forms
  for each row execute function public.set_updated_at();

alter table public.tenant_dmp_forms enable row level security;

drop policy if exists "the tenancy's two sides read the DMP form" on public.tenant_dmp_forms;
create policy "the tenancy's two sides read the DMP form"
  on public.tenant_dmp_forms for select to authenticated
  using (tenancy_id in (select public.rent_tenancy_ids()));

revoke all on public.tenant_dmp_forms from anon;
revoke insert, update, delete on public.tenant_dmp_forms from authenticated;
grant select on public.tenant_dmp_forms to authenticated;

-- 2. The rental agreement --------------------------------------------------------------

create table if not exists public.tenancy_agreements (
  tenancy_id uuid primary key references public.tenancies (id) on delete cascade,
  term_months smallint not null check (term_months between 1 and 60),
  -- Days of written notice (clauses 7, 14) and days to return the advance
  -- (clause 5). Empty prints as a blank line.
  rent_notice_days smallint check (rent_notice_days is null or rent_notice_days between 1 and 365),
  end_notice_days smallint check (end_notice_days is null or end_notice_days between 1 and 365),
  advance_return_days smallint check (advance_return_days is null or advance_return_days between 1 and 365),
  -- Clause 8: who pays each utility.
  electricity_by text not null check (electricity_by in ('tenant', 'landlord')),
  electricity_meter text check (electricity_meter is null or char_length(electricity_meter) between 1 and 30),
  gas_by text not null check (gas_by in ('tenant', 'landlord', 'none')),
  water_by text not null check (water_by in ('tenant', 'landlord')),
  service_by text not null check (service_by in ('tenant', 'landlord', 'none')),
  service_amount integer check (service_amount is null or service_amount between 1 and 1000000),
  furnishings text check (furnishings is null or char_length(furnishings) between 2 and 500),
  extra_terms text check (extra_terms is null or char_length(extra_terms) between 2 and 1000),
  prepared_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenancy_agreements_service_check check (service_by <> 'none' or service_amount is null)
);

comment on table public.tenancy_agreements is
  'H5: the terms of a tenancy''s rental agreement, prepared by the landlord side. Read by the two sides (not admins); written only by save_tenancy_agreement.';

drop trigger if exists tenancy_agreements_set_updated_at on public.tenancy_agreements;
create trigger tenancy_agreements_set_updated_at
  before update on public.tenancy_agreements
  for each row execute function public.set_updated_at();

alter table public.tenancy_agreements enable row level security;

drop policy if exists "the tenancy's two sides read the agreement" on public.tenancy_agreements;
create policy "the tenancy's two sides read the agreement"
  on public.tenancy_agreements for select to authenticated
  using (tenancy_id in (select public.rent_tenancy_ids()));

revoke all on public.tenancy_agreements from anon;
revoke insert, update, delete on public.tenancy_agreements from authenticated;
grant select on public.tenancy_agreements to authenticated;

-- 3. The first party's own details --------------------------------------------------------

create table if not exists public.landlord_details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  father_name text not null check (char_length(father_name) between 2 and 80),
  -- AES-256-GCM, written by the app server like tenant_verifications (F8),
  -- bound to the member's id. Optional: an empty NID prints as a blank line.
  nid_encrypted text
    check (nid_encrypted is null or (char_length(nid_encrypted) <= 200
      and nid_encrypted ~ '^v1:[A-Za-z0-9+/]+={0,2}:[A-Za-z0-9+/]+={0,2}:[A-Za-z0-9+/]+={0,2}$')),
  nid_last4 text check (nid_last4 is null or nid_last4 ~ '^[0-9]{4}$'),
  address text not null check (char_length(address) between 10 and 300),
  updated_at timestamptz not null default now(),
  constraint landlord_details_nid_check check ((nid_encrypted is null) = (nid_last4 is null))
);

comment on table public.landlord_details is
  'H5: a member''s own details for the first party of their rental agreements. Read directly only by that member; the tenancy''s two sides get them through tenancy_papers(). Written only by save_landlord_details.';

drop trigger if exists landlord_details_set_updated_at on public.landlord_details;
create trigger landlord_details_set_updated_at
  before update on public.landlord_details
  for each row execute function public.set_updated_at();

alter table public.landlord_details enable row level security;

drop policy if exists "members read their own landlord details" on public.landlord_details;
create policy "members read their own landlord details"
  on public.landlord_details for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.landlord_details from anon;
revoke insert, update, delete on public.landlord_details from authenticated;
grant select on public.landlord_details to authenticated;

-- 4. New notification type --------------------------------------------------------------
--   tenancy_papers  the landlord side: the tenant filled in or changed the DMP form
--                   the tenant: the landlord side prepared or changed the agreement
--   data: paper (dmp_form or agreement), changed (false the first time), and
--   title, listing_type, unit_label, member_name, tenancy_id as in H4.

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
    'tenancy_papers'
  )
);

-- 5. Helpers (internal) ---------------------------------------------------------------------

-- A text value from a jsonb object, trimmed; null when missing or empty.
create or replace function public.papers_text(p jsonb, p_key text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(coalesce(p ->> p_key, ''), '^\s+|\s+$', '', 'g'), '');
$$;

revoke execute on function public.papers_text(jsonb, text) from public, anon, authenticated;

-- True when the value is null or a Bangladeshi mobile number in E.164.
create or replace function public.papers_phone_ok(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or p ~ '^\+8801[3-9][0-9]{8}$';
$$;

revoke execute on function public.papers_phone_ok(text) from public, anon, authenticated;

-- True when the value is null or its length is in the range.
create or replace function public.papers_len_ok(p text, p_min integer, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or char_length(p) between p_min and p_max;
$$;

revoke execute on function public.papers_len_ok(text, integer, integer) from public, anon, authenticated;

-- 6. The tenant fills in the DMP form -----------------------------------------------------
-- Only the tenant of an active tenancy, not while suspended. Every field is
-- checked again here (the app checks them first). Saving the same values
-- again changes nothing and tells nobody; otherwise the landlord side is
-- told (changed is false the first time).

create or replace function public.save_dmp_form(p_tenancy_id uuid, p_form jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_old public.tenant_dmp_forms%rowtype;
  v_had boolean;
  v_new jsonb;
  v_birth date;
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_member jsonb;
  v_members jsonb := '[]'::jsonb;
  v_name text;
  v_age_text text;
  v_occ text;
  v_phone text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  select * into v_t from public.tenancies where id = p_tenancy_id for update;
  if not found or v_t.tenant_id is distinct from v_uid then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_t.status <> 'active' then
    raise exception 'tenancy_changed' using errcode = 'P0001';
  end if;
  if p_form is null or jsonb_typeof(p_form) <> 'object' then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  if coalesce(p_form ->> 'birth_date', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'birth_date_invalid' using errcode = '22023';
  end if;
  begin
    v_birth := (p_form ->> 'birth_date')::date;
  exception when others then
    raise exception 'birth_date_invalid' using errcode = '22023';
  end;
  -- At least 15 years old (a student in a mess) and not before 1900.
  if v_birth < date '1900-01-01' or v_birth > (v_today - interval '15 years')::date then
    raise exception 'birth_date_invalid' using errcode = '22023';
  end if;

  -- The members, in the order typed.
  if p_form -> 'members' is not null and jsonb_typeof(p_form -> 'members') <> 'null' then
    if jsonb_typeof(p_form -> 'members') <> 'array' or jsonb_array_length(p_form -> 'members') > 15 then
      raise exception 'invalid_values' using errcode = '22023';
    end if;
    for v_member in select * from jsonb_array_elements(p_form -> 'members') loop
      if jsonb_typeof(v_member) <> 'object' then
        raise exception 'invalid_values' using errcode = '22023';
      end if;
      v_name := public.papers_text(v_member, 'name');
      v_age_text := public.papers_text(v_member, 'age');
      v_occ := public.papers_text(v_member, 'occupation');
      v_phone := public.papers_text(v_member, 'phone');
      if v_name is null or not public.papers_len_ok(v_name, 2, 80)
        or v_age_text is null or v_age_text !~ '^[0-9]{1,3}$' or v_age_text::integer > 120
        or not public.papers_len_ok(v_occ, 2, 80)
        or not public.papers_phone_ok(v_phone)
      then
        raise exception 'invalid_values' using errcode = '22023';
      end if;
      v_members := v_members || jsonb_build_array(jsonb_build_object(
        'name', v_name, 'age', v_age_text::integer, 'occupation', v_occ, 'phone', v_phone
      ));
    end loop;
  end if;

  v_new := jsonb_build_object(
    'father_name', public.papers_text(p_form, 'father_name'),
    'birth_date', v_birth,
    'marital_status', public.papers_text(p_form, 'marital_status'),
    'religion', public.papers_text(p_form, 'religion'),
    'education', public.papers_text(p_form, 'education'),
    'occupation', public.papers_text(p_form, 'occupation'),
    'workplace', public.papers_text(p_form, 'workplace'),
    'email', lower(public.papers_text(p_form, 'email')),
    'emergency_name', public.papers_text(p_form, 'emergency_name'),
    'emergency_relation', public.papers_text(p_form, 'emergency_relation'),
    'emergency_phone', public.papers_text(p_form, 'emergency_phone'),
    'emergency_address', public.papers_text(p_form, 'emergency_address'),
    'members', v_members,
    'worker_name', public.papers_text(p_form, 'worker_name'),
    'worker_phone', public.papers_text(p_form, 'worker_phone'),
    'worker_address', public.papers_text(p_form, 'worker_address'),
    'driver_name', public.papers_text(p_form, 'driver_name'),
    'driver_phone', public.papers_text(p_form, 'driver_phone'),
    'driver_address', public.papers_text(p_form, 'driver_address'),
    'prev_landlord_name', public.papers_text(p_form, 'prev_landlord_name'),
    'prev_landlord_phone', public.papers_text(p_form, 'prev_landlord_phone'),
    'prev_address', public.papers_text(p_form, 'prev_address'),
    'leave_reason', public.papers_text(p_form, 'leave_reason')
  );

  if v_new ->> 'father_name' is null or not public.papers_len_ok(v_new ->> 'father_name', 2, 80)
    or v_new ->> 'marital_status' is null
    or v_new ->> 'marital_status' not in ('single', 'married', 'widowed', 'divorced')
    or (v_new ->> 'religion' is not null
      and v_new ->> 'religion' not in ('islam', 'hinduism', 'buddhism', 'christianity', 'other'))
    or not public.papers_len_ok(v_new ->> 'education', 2, 80)
    or v_new ->> 'occupation' is null or not public.papers_len_ok(v_new ->> 'occupation', 2, 80)
    or not public.papers_len_ok(v_new ->> 'workplace', 2, 200)
    or (v_new ->> 'email' is not null and (char_length(v_new ->> 'email') > 120
      or v_new ->> 'email' !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'))
    or v_new ->> 'emergency_name' is null or not public.papers_len_ok(v_new ->> 'emergency_name', 2, 80)
    or v_new ->> 'emergency_relation' is null or not public.papers_len_ok(v_new ->> 'emergency_relation', 2, 40)
    or v_new ->> 'emergency_phone' is null or not public.papers_phone_ok(v_new ->> 'emergency_phone')
    or v_new ->> 'emergency_address' is null or not public.papers_len_ok(v_new ->> 'emergency_address', 5, 200)
    or not public.papers_len_ok(v_new ->> 'worker_name', 2, 80)
    or not public.papers_phone_ok(v_new ->> 'worker_phone')
    or not public.papers_len_ok(v_new ->> 'worker_address', 5, 200)
    or (v_new ->> 'worker_name' is null and (v_new ->> 'worker_phone' is not null or v_new ->> 'worker_address' is not null))
    or not public.papers_len_ok(v_new ->> 'driver_name', 2, 80)
    or not public.papers_phone_ok(v_new ->> 'driver_phone')
    or not public.papers_len_ok(v_new ->> 'driver_address', 5, 200)
    or (v_new ->> 'driver_name' is null and (v_new ->> 'driver_phone' is not null or v_new ->> 'driver_address' is not null))
    or not public.papers_len_ok(v_new ->> 'prev_landlord_name', 2, 80)
    or not public.papers_phone_ok(v_new ->> 'prev_landlord_phone')
    or not public.papers_len_ok(v_new ->> 'prev_address', 5, 200)
    or not public.papers_len_ok(v_new ->> 'leave_reason', 2, 200)
  then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  select * into v_old from public.tenant_dmp_forms where tenancy_id = v_t.id for update;
  v_had := found;
  -- The same values again: nothing to save, nobody to tell.
  if v_had and (to_jsonb(v_old) - 'tenancy_id' - 'tenant_id' - 'created_at' - 'updated_at') = v_new then
    return;
  end if;

  insert into public.tenant_dmp_forms (
    tenancy_id, tenant_id, father_name, birth_date, marital_status, religion, education,
    occupation, workplace, email, emergency_name, emergency_relation, emergency_phone,
    emergency_address, members, worker_name, worker_phone, worker_address, driver_name,
    driver_phone, driver_address, prev_landlord_name, prev_landlord_phone, prev_address,
    leave_reason
  ) values (
    v_t.id, v_uid, v_new ->> 'father_name', v_birth, v_new ->> 'marital_status',
    v_new ->> 'religion', v_new ->> 'education', v_new ->> 'occupation', v_new ->> 'workplace',
    v_new ->> 'email', v_new ->> 'emergency_name', v_new ->> 'emergency_relation',
    v_new ->> 'emergency_phone', v_new ->> 'emergency_address', v_members,
    v_new ->> 'worker_name', v_new ->> 'worker_phone', v_new ->> 'worker_address',
    v_new ->> 'driver_name', v_new ->> 'driver_phone', v_new ->> 'driver_address',
    v_new ->> 'prev_landlord_name', v_new ->> 'prev_landlord_phone', v_new ->> 'prev_address',
    v_new ->> 'leave_reason'
  )
  on conflict (tenancy_id) do update set
    father_name = excluded.father_name,
    birth_date = excluded.birth_date,
    marital_status = excluded.marital_status,
    religion = excluded.religion,
    education = excluded.education,
    occupation = excluded.occupation,
    workplace = excluded.workplace,
    email = excluded.email,
    emergency_name = excluded.emergency_name,
    emergency_relation = excluded.emergency_relation,
    emergency_phone = excluded.emergency_phone,
    emergency_address = excluded.emergency_address,
    members = excluded.members,
    worker_name = excluded.worker_name,
    worker_phone = excluded.worker_phone,
    worker_address = excluded.worker_address,
    driver_name = excluded.driver_name,
    driver_phone = excluded.driver_phone,
    driver_address = excluded.driver_address,
    prev_landlord_name = excluded.prev_landlord_name,
    prev_landlord_phone = excluded.prev_landlord_phone,
    prev_address = excluded.prev_address,
    leave_reason = excluded.leave_reason;

  perform public.notify_listing_side(
    v_t.listing_id, v_uid, 'tenancy_papers', v_t.request_id,
    public.rent_notice_data(v_t, v_uid) || jsonb_build_object('paper', 'dmp_form', 'changed', v_had)
  );
end;
$$;

revoke execute on function public.save_dmp_form(uuid, jsonb) from public, anon;
grant execute on function public.save_dmp_form(uuid, jsonb) to authenticated;

-- 7. The landlord side prepares the agreement -------------------------------------------
-- The ad's poster and the building's managers (rent_tenancy_side), while
-- the tenancy is active and they are not suspended. Saving the same terms
-- again changes nothing; otherwise the tenant is told.

create or replace function public.save_tenancy_agreement(p_tenancy_id uuid, p_terms jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.tenancies%rowtype;
  v_old public.tenancy_agreements%rowtype;
  v_had boolean;
  v_new jsonb;
  v_key text;
  v_num text;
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
  if p_terms is null or jsonb_typeof(p_terms) <> 'object' then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  -- Whole numbers: the term (required) and the three periods and the service charge (optional).
  foreach v_key in array array['term_months', 'rent_notice_days', 'end_notice_days', 'advance_return_days', 'service_amount'] loop
    v_num := public.papers_text(p_terms, v_key);
    if v_num is not null and v_num !~ '^[0-9]{1,7}$' then
      raise exception 'invalid_values' using errcode = '22023';
    end if;
  end loop;

  v_new := jsonb_build_object(
    'term_months', (public.papers_text(p_terms, 'term_months'))::integer,
    'rent_notice_days', (public.papers_text(p_terms, 'rent_notice_days'))::integer,
    'end_notice_days', (public.papers_text(p_terms, 'end_notice_days'))::integer,
    'advance_return_days', (public.papers_text(p_terms, 'advance_return_days'))::integer,
    'electricity_by', public.papers_text(p_terms, 'electricity_by'),
    'electricity_meter', public.papers_text(p_terms, 'electricity_meter'),
    'gas_by', public.papers_text(p_terms, 'gas_by'),
    'water_by', public.papers_text(p_terms, 'water_by'),
    'service_by', public.papers_text(p_terms, 'service_by'),
    'service_amount', (public.papers_text(p_terms, 'service_amount'))::integer,
    'furnishings', public.papers_text(p_terms, 'furnishings'),
    'extra_terms', public.papers_text(p_terms, 'extra_terms')
  );

  if (v_new ->> 'term_months') is null or (v_new ->> 'term_months')::integer not between 1 and 60
    or coalesce((v_new ->> 'rent_notice_days')::integer, 1) not between 1 and 365
    or coalesce((v_new ->> 'end_notice_days')::integer, 1) not between 1 and 365
    or coalesce((v_new ->> 'advance_return_days')::integer, 1) not between 1 and 365
    or coalesce(v_new ->> 'electricity_by', '') not in ('tenant', 'landlord')
    or not public.papers_len_ok(v_new ->> 'electricity_meter', 1, 30)
    or coalesce(v_new ->> 'gas_by', '') not in ('tenant', 'landlord', 'none')
    or coalesce(v_new ->> 'water_by', '') not in ('tenant', 'landlord')
    or coalesce(v_new ->> 'service_by', '') not in ('tenant', 'landlord', 'none')
    or coalesce((v_new ->> 'service_amount')::integer, 1) not between 1 and 1000000
    or (v_new ->> 'service_by' = 'none' and v_new ->> 'service_amount' is not null)
    or not public.papers_len_ok(v_new ->> 'furnishings', 2, 500)
    or not public.papers_len_ok(v_new ->> 'extra_terms', 2, 1000)
  then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  select * into v_old from public.tenancy_agreements where tenancy_id = v_t.id for update;
  v_had := found;
  if v_had and (to_jsonb(v_old) - 'tenancy_id' - 'prepared_by' - 'created_at' - 'updated_at') = v_new then
    return;
  end if;

  insert into public.tenancy_agreements (
    tenancy_id, term_months, rent_notice_days, end_notice_days, advance_return_days,
    electricity_by, electricity_meter, gas_by, water_by, service_by, service_amount,
    furnishings, extra_terms, prepared_by
  ) values (
    v_t.id, (v_new ->> 'term_months')::smallint, (v_new ->> 'rent_notice_days')::smallint,
    (v_new ->> 'end_notice_days')::smallint, (v_new ->> 'advance_return_days')::smallint,
    v_new ->> 'electricity_by', v_new ->> 'electricity_meter', v_new ->> 'gas_by',
    v_new ->> 'water_by', v_new ->> 'service_by', (v_new ->> 'service_amount')::integer,
    v_new ->> 'furnishings', v_new ->> 'extra_terms', v_uid
  )
  on conflict (tenancy_id) do update set
    term_months = excluded.term_months,
    rent_notice_days = excluded.rent_notice_days,
    end_notice_days = excluded.end_notice_days,
    advance_return_days = excluded.advance_return_days,
    electricity_by = excluded.electricity_by,
    electricity_meter = excluded.electricity_meter,
    gas_by = excluded.gas_by,
    water_by = excluded.water_by,
    service_by = excluded.service_by,
    service_amount = excluded.service_amount,
    furnishings = excluded.furnishings,
    extra_terms = excluded.extra_terms,
    prepared_by = excluded.prepared_by;

  if v_t.tenant_id is distinct from v_uid then
    perform public.add_notification(
      v_t.tenant_id, 'tenancy_papers', v_t.request_id, v_t.listing_id,
      public.rent_notice_data(v_t, v_uid) || jsonb_build_object('paper', 'agreement', 'changed', v_had)
    );
  end if;
end;
$$;

revoke execute on function public.save_tenancy_agreement(uuid, jsonb) from public, anon;
grant execute on function public.save_tenancy_agreement(uuid, jsonb) to authenticated;

-- 8. The first party's own details --------------------------------------------------------
-- A member saves their own father's name, NID (encrypted by the app server,
-- with its last 4 digits) and address. An empty NID keeps the one saved
-- before. Used on the agreements of ads they posted as owner or subletting
-- tenant.

create or replace function public.save_landlord_details(
  p_father_name text,
  p_address text,
  p_nid_encrypted text,
  p_nid_last4 text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_father text := nullif(regexp_replace(coalesce(p_father_name, ''), '^\s+|\s+$', '', 'g'), '');
  v_address text := nullif(regexp_replace(coalesce(p_address, ''), '^\s+|\s+$', '', 'g'), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  perform public.require_not_banned();

  if v_father is null or not public.papers_len_ok(v_father, 2, 80)
    or v_address is null or not public.papers_len_ok(v_address, 10, 300)
    or (p_nid_encrypted is null) <> (p_nid_last4 is null)
    or (p_nid_encrypted is not null and (char_length(p_nid_encrypted) > 200
      or p_nid_encrypted !~ '^v1:[A-Za-z0-9+/]+={0,2}:[A-Za-z0-9+/]+={0,2}:[A-Za-z0-9+/]+={0,2}$'))
    or (p_nid_last4 is not null and p_nid_last4 !~ '^[0-9]{4}$')
  then
    raise exception 'invalid_values' using errcode = '22023';
  end if;

  insert into public.landlord_details (user_id, father_name, nid_encrypted, nid_last4, address)
  values (v_uid, v_father, p_nid_encrypted, p_nid_last4, v_address)
  on conflict (user_id) do update set
    father_name = excluded.father_name,
    -- An empty NID keeps the saved one.
    nid_encrypted = coalesce(excluded.nid_encrypted, public.landlord_details.nid_encrypted),
    nid_last4 = coalesce(excluded.nid_last4, public.landlord_details.nid_last4),
    address = excluded.address;
end;
$$;

revoke execute on function public.save_landlord_details(text, text, text, text) from public, anon;
grant execute on function public.save_landlord_details(text, text, text, text) to authenticated;

-- 9. Reading both papers ------------------------------------------------------------------
-- For the tenancy's tenant and its landlord side only (no row for admins
-- and strangers): the DMP form and the agreement as saved, what the tenant
-- shared on accepting (F8: NID encrypted, photo path, permanent address)
-- and the tenant's mobile number (both sides print it on the papers),
-- the unit's size and rooms, the ad's contact number and what it said about
-- bills (defaults for the agreement form), the H4 due day, and the first
-- party's details when the ad's poster is the first party (not a
-- caretaker). NID numbers stay encrypted here; the app server decrypts them
-- only when a member asks to see them (F8 rule).

create or replace function public.tenancy_papers(p_tenancy_id uuid)
returns table (
  my_side text,
  dmp jsonb,
  agreement jsonb,
  unit_size_sqft integer,
  unit_bedrooms smallint,
  unit_furnishing public.furnishing,
  ad_phone text,
  ad_owner_name text,
  ad_electricity public.electricity_billing,
  ad_water public.water_billing,
  ad_gas public.gas_billing,
  ad_service_charge integer,
  due_day smallint,
  due_next_month boolean,
  tenant_nid_encrypted text,
  tenant_nid_last4 text,
  tenant_permanent_address text,
  tenant_photo_path text,
  tenant_phone text,
  first_party_is_poster boolean,
  first_party_is_me boolean,
  first_party_father_name text,
  first_party_nid_encrypted text,
  first_party_nid_last4 text,
  first_party_address text,
  can_edit_dmp boolean,
  can_edit_agreement boolean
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
    x.side,
    (select to_jsonb(f) - 'tenant_id' from public.tenant_dmp_forms f where f.tenancy_id = x.id),
    (select to_jsonb(a) - 'prepared_by' from public.tenancy_agreements a where a.tenancy_id = x.id),
    u.size_sqft, u.bedrooms, u.furnishing,
    lp.contact_phone, l.owner_name, l.electricity, l.water, l.gas_bill, l.service_charge,
    d.due_day, d.next_month,
    v.nid_encrypted, v.nid_last4, v.permanent_address, v.photo_path,
    tp.phone,
    l.posted_as <> 'caretaker',
    l.posted_as <> 'caretaker' and x.landlord_id = (select auth.uid()),
    case when l.posted_as <> 'caretaker' then ld.father_name end,
    case when l.posted_as <> 'caretaker' then ld.nid_encrypted end,
    case when l.posted_as <> 'caretaker' then ld.nid_last4 end,
    case when l.posted_as <> 'caretaker' then ld.address end,
    x.side = 'tenant' and x.status = 'active' and not x.me_banned,
    x.side = 'landlord' and x.status = 'active' and not x.me_banned
  from x
  join public.listings l on l.id = x.listing_id
  join public.units u on u.id = x.unit_id
  left join public.listing_private lp on lp.listing_id = l.id
  left join public.rent_due_days d on d.tenancy_id = x.id
  left join public.tenant_verifications v on v.request_id = x.request_id
  left join public.landlord_details ld on ld.user_id = x.landlord_id
  left join public.profile_private tp on tp.user_id = x.tenant_id
  where x.side is not null;
$$;

revoke execute on function public.tenancy_papers(uuid) from public, anon;
grant execute on function public.tenancy_papers(uuid) to authenticated;

-- 10. Opening the papers reads their news ---------------------------------------------------
-- The tenancy page and the two papers' pages mark the caller's
-- tenancy_papers notifications of that tenancy as read. Returns how many.

create or replace function public.mark_papers_notifications_read(p_tenancy_id uuid)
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
    and type = 'tenancy_papers'
    and data ->> 'tenancy_id' = p_tenancy_id::text;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_papers_notifications_read(uuid) from public, anon;
grant execute on function public.mark_papers_notifications_read(uuid) to authenticated;
