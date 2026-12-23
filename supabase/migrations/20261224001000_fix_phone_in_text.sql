-- Fix: a mobile number in an ad's text was missed when a digit stood before
-- or after it. Found on 2026-12-24 while testing the admin review alerts:
-- the title "3 bedroom flat in Mirpur 12" with the description
-- "01712345678" went live without a check.
--
-- Why: the F5 check removed every space first, so the title's 12 and the
-- number became one long number (1201712345678), which is not a mobile
-- number. The same happened with "Rent 20000 017..." and "017... 4th floor".
-- Now the spaces stay, and the pattern itself allows spaces, dots, dashes
-- and brackets between the digits of the number. The title, description,
-- rules and other charges are kept apart with a "|". Everything the old
-- check caught is still caught.
--
-- compute_listing_flags is otherwise the same as in F5. No new table. Safe
-- to run twice. Ads that are live already are not checked again.

create or replace function public.text_has_mobile(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- Bangla digits count too. +88 or 88 in front is optional.
  select translate(coalesce(p_text, ''), '০১২৩৪৫৬৭৮৯', '0123456789')
    ~ '(^|[^0-9])(\+?[[:space:].()-]*8[[:space:].()-]*8[[:space:].()-]*)?0[[:space:].()-]*1[[:space:].()-]*[3-9]([[:space:].()-]*[0-9]){8}([^0-9]|$)';
$$;

revoke execute on function public.text_has_mobile(text) from public, anon, authenticated;

create or replace function public.compute_listing_flags(p_listing_id uuid)
returns table (flag text, detail jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_l public.listings%rowtype;
  v_building_id uuid;
  v_area_id integer;
  v_thana_id integer;
  v_phones text[];
  v_text text;
  v_words text[];
  v_ids uuid[];
  v_count integer;
  v_median numeric;
  v_n integer;
  v_scope text := 'area';
  v_low integer;
  v_high integer;
begin
  select * into v_l from public.listings where id = p_listing_id;
  if not found then
    return;
  end if;

  select u.building_id, b.area_id, a.thana_id
  into v_building_id, v_area_id, v_thana_id
  from public.units u
  join public.buildings b on b.id = u.building_id
  join public.areas a on a.id = b.area_id
  where u.id = v_l.unit_id;

  -- New member: the first ad always waits for an admin.
  if exists (select 1 from public.profiles where id = v_l.posted_by and trust_level = 0) then
    return query select 'new_member'::text, '{}'::jsonb;
  end if;

  -- Rejected before: an admin looks again after the poster's changes.
  if v_l.rejection_reason is not null then
    return query select 'was_rejected'::text, jsonb_build_object('reason', v_l.rejection_reason);
  end if;

  -- Same photo file on another ad (not a draft) in another building or by
  -- another member. The same owner using one photo of the gate for two flats
  -- in one building is normal; a copied photo is a sign of a fake ad.
  select array_agg(distinct o.listing_id) into v_ids
  from public.listing_photos p
  join public.listing_photos o on o.content_hash = p.content_hash and o.listing_id <> p.listing_id
  join public.listings ol on ol.id = o.listing_id
  join public.units ou on ou.id = ol.unit_id
  where p.listing_id = p_listing_id
    and p.content_hash is not null
    and ol.status <> 'draft'
    and (ou.building_id <> v_building_id or ol.posted_by <> v_l.posted_by);
  if v_ids is not null then
    return query select 'photo_reused'::text, jsonb_build_object('listing_ids', to_jsonb(v_ids));
  end if;

  -- Phone numbers (broker signals). Counted per building, so an owner with
  -- many flats in one building is not flagged for that.
  select array_remove(array[c.contact_phone, c.whatsapp], null) into v_phones
  from public.listing_private c
  where c.listing_id = p_listing_id;

  if coalesce(cardinality(v_phones), 0) > 0 then
    select count(distinct u.building_id) into v_count
    from public.listing_private c
    join public.listings l on l.id = c.listing_id
    join public.units u on u.id = l.unit_id
    where (c.contact_phone = any (v_phones) or c.whatsapp = any (v_phones))
      and l.id <> p_listing_id
      and l.status in ('pending_review', 'active', 'hidden')
      and u.building_id <> v_building_id;
    if v_count >= 3 then
      return query select 'phone_many_ads'::text, jsonb_build_object('buildings', v_count + 1);
    end if;

    select count(*) into v_count
    from (
      select l.posted_by as member
      from public.listing_private c
      join public.listings l on l.id = c.listing_id
      where (c.contact_phone = any (v_phones) or c.whatsapp = any (v_phones))
        and l.posted_by <> v_l.posted_by
        and l.status in ('pending_review', 'active', 'hidden')
      union
      select pp.user_id
      from public.profile_private pp
      where pp.phone = any (v_phones) and pp.user_id <> v_l.posted_by
    ) others;
    if v_count > 0 then
      return query select 'phone_other_member'::text, jsonb_build_object('members', v_count);
    end if;
  end if;

  -- Words such as commission or broker in the ad's text.
  v_text := public.search_compact(concat_ws(' ', v_l.title, v_l.description, v_l.extra_rules, v_l.other_charges));
  select array_agg(w.word order by w.word) into v_words
  from public.moderation_words w
  where public.search_compact(w.word) <> ''
    and position(public.search_compact(w.word) in v_text) > 0;
  if v_words is not null then
    return query select 'banned_words'::text, jsonb_build_object('words', to_jsonb(v_words));
  end if;

  -- A mobile number in the text skips the 20 a day reveal limit.
  if public.text_has_mobile(concat_ws(' | ', v_l.title, v_l.description, v_l.extra_rules, v_l.other_charges)) then
    return query select 'phone_in_text'::text, '{}'::jsonb;
  end if;

  -- Rent far from the usual rent: below 40% or above 3 times the median of
  -- live ads of the same type in the area (or the thana when the area has
  -- fewer than 5). With too few ads to compare, only amounts that are very
  -- unlikely in Dhaka are flagged. Bait ads with a very low rent are a
  -- common scam.
  if v_l.monthly_rent is not null then
    select percentile_cont(0.5) within group (order by l.monthly_rent), count(*)
    into v_median, v_n
    from public.listings l
    join public.units u on u.id = l.unit_id
    join public.buildings b on b.id = u.building_id
    where l.status = 'active' and l.id <> p_listing_id
      and l.listing_type = v_l.listing_type
      and b.area_id = v_area_id;

    if v_n < 5 then
      v_scope := 'thana';
      select percentile_cont(0.5) within group (order by l.monthly_rent), count(*)
      into v_median, v_n
      from public.listings l
      join public.units u on u.id = l.unit_id
      join public.buildings b on b.id = u.building_id
      join public.areas a on a.id = b.area_id
      where l.status = 'active' and l.id <> p_listing_id
        and l.listing_type = v_l.listing_type
        and a.thana_id = v_thana_id;
    end if;

    if v_n >= 5 then
      if v_l.monthly_rent < v_median * 0.4 or v_l.monthly_rent > v_median * 3 then
        return query select 'rent_outlier'::text, jsonb_build_object(
          'rent', v_l.monthly_rent, 'median', round(v_median), 'scope', v_scope, 'ads', v_n
        );
      end if;
    else
      v_low := case v_l.listing_type when 'flat' then 4000 when 'mess_seat' then 1000 else 2000 end;
      v_high := case v_l.listing_type when 'flat' then 300000 when 'mess_seat' then 15000 else 60000 end;
      if v_l.monthly_rent < v_low or v_l.monthly_rent > v_high then
        return query select 'rent_outlier'::text, jsonb_build_object(
          'rent', v_l.monthly_rent, 'low', v_low, 'high', v_high, 'scope', 'fixed'
        );
      end if;
    end if;
  end if;
end;
$$;

revoke execute on function public.compute_listing_flags(uuid) from public, anon, authenticated;
