-- Admin review alerts: admins hear when an ad waits for them.
-- Until now an ad that went to the review queue told nobody: an admin only
-- saw it after opening the dashboard or the queue. Now each admin gets a
-- notification (in the app and by email, like every F9 notification) when
-- an ad enters the queue:
--   ad_needs_review   every admin, except the ad's own poster (nobody can
--                     approve their own ad)
--     data: title (the ad's title), listing_type. listing_id is set.
--
-- 1. It is written by the listings trigger, so every way into the queue
--    counts: a new ad (submit_listing), an edit of a live ad
--    (edit_live_listing) and a reused photo (add_listing_photo).
-- 2. No repeats: while an admin still has an unread one about the same ad
--    (the poster took it back and sent it in again), nothing new is sent.
-- 3. When an admin decides (approve or reject), the other admins' unread
--    ones about that ad are marked read, and their emails that were not
--    sent yet are skipped, so two admins do not check the same ad. The same
--    happens when the poster takes the ad back, fixes it and it goes live
--    without a check.
--
-- No new table. Safe to run twice. It only adds: the live site's code keeps
-- working while this has run on the database and the code is not merged yet.

-- 1. The new type ------------------------------------------------------------------------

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
    'building_notice', 'building_alert',
    'ad_needs_review'
  )
);

-- 2. notify_listing_change (F9, F10): also the admins -----------------------------------------
-- The part for the poster is the same as in F10.

create or replace function public.notify_listing_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type text;
  v_admin uuid;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;

  -- The ad enters the review queue: tell the admins (not suspended ones, as in is_admin).
  if new.status = 'pending_review' then
    for v_admin in
      select p.id
      from public.profiles p
      where p.is_admin and not p.is_banned
        and p.id is distinct from new.posted_by
        and not exists (
          select 1 from public.notifications n
          where n.listing_id = new.id and n.user_id = p.id
            and n.type = 'ad_needs_review' and n.read_at is null
        )
    loop
      perform public.add_notification(
        v_admin, 'ad_needs_review', null, new.id,
        jsonb_build_object('title', new.title, 'listing_type', new.listing_type)
      );
    end loop;
    return null;
  end if;

  -- An admin decided, or the poster took the ad back, fixed it and it went
  -- live without a check: nothing is left to do, for any admin.
  if new.status in ('active', 'rejected') then
    update public.notification_emails e
    set status = 'skipped', last_error = 'reviewed'
    from public.notifications n
    where n.id = e.notification_id
      and n.listing_id = new.id and n.type = 'ad_needs_review'
      and e.status in ('pending', 'failed');
    update public.notifications
    set read_at = now()
    where listing_id = new.id and type = 'ad_needs_review' and read_at is null;
  end if;

  if old.status = 'pending_review' and new.status = 'active' then
    v_type := 'ad_approved';
  elsif old.status in ('pending_review', 'active', 'hidden') and new.status = 'rejected' then
    v_type := 'ad_rejected';
  elsif old.status = 'active' and new.status = 'hidden' then
    -- An admin, or three reports.
    v_type := 'ad_hidden';
  elsif old.status = 'hidden' and new.status = 'active' then
    v_type := 'ad_restored';
  elsif old.status = 'active' and new.status = 'expired' then
    -- F10: the 30 days are over (the scheduled job).
    v_type := 'ad_expired';
  else
    return null;
  end if;

  if new.posted_by is not distinct from auth.uid() then
    return null;
  end if;
  -- A ban hides and rejects every ad of the member at once; the member sees
  -- the suspension notice instead.
  if exists (select 1 from public.profiles where id = new.posted_by and is_banned) then
    return null;
  end if;

  perform public.add_notification(
    new.posted_by, v_type, null, new.id,
    jsonb_build_object('title', new.title, 'listing_type', new.listing_type)
  );
  return null;
end;
$$;

revoke execute on function public.notify_listing_change() from public, anon, authenticated;
