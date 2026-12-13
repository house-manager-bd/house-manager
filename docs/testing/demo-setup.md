# Demo setup on house-manager-dev (pre-defense, 2026-12-11)

The live site and every preview use house-manager-dev, so the demo runs there with clean data. Demo data belongs to separate accounts, `housemanagerbd+demo...@gmail.com`, which every clean-up query from now on leaves alone. Test data (N, M1, M2, M3, admins, E2E runs) can still be cleaned at any time.

**Important:** do not run Query 2 of F10.md, F11.md or F12.md any more. They clean every `housemanagerbd+` account, demo accounts included. Use Query B below instead.

## 1. Look first (changes nothing)

Supabase, project house-manager-dev, **SQL Editor**:

```sql
-- Query A: what is on the database now, one row per account
select u.email,
       p.full_name,
       p.is_admin,
       (select count(*) from public.buildings b where b.created_by = u.id) as buildings,
       (select count(*) from public.listings l where l.posted_by = u.id) as ads,
       (select count(*) from public.listings l where l.posted_by = u.id and l.status = 'active') as live_ads,
       (select count(*) from public.rental_requests r where r.tenant_id = u.id) as requests,
       (select count(*) from public.tenancies t where t.tenant_id = u.id or t.landlord_id = u.id) as tenancies
from auth.users u
join public.profiles p on p.id = u.id
order by u.email like 'housemanagerbd+%', u.email;
```

Accounts that are not `housemanagerbd+` addresses are listed first. If any of them has buildings, ads, requests or tenancies, stop and tell Claude: Query B does not touch them, and their ads would still show in the demo.

## 2. Clean up the test data

```sql
-- Query B: clean-up. Deletes the data of every test account (housemanagerbd+...),
-- not the accounts themselves. Demo accounts (housemanagerbd+demo...) are left alone.

-- H2: the rent receipts of the test tenancies first (a tenancy with receipts cannot be deleted).
delete from public.rent_payments
where tenancy_id in (select id from public.tenancies
  where tenant_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%')
     or landlord_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%'));
-- H3: the maintenance requests of the test tenancies (their updates go with them).
delete from public.maintenance_requests
where tenancy_id in (select id from public.tenancies
  where tenant_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%')
     or landlord_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%'));
delete from public.tenancies
where tenant_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%')
   or landlord_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.rental_requests
where tenant_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.saved_listings
where user_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.reports
where reporter_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.contact_reveals
where user_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.building_invites
where invited_by in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%')
   or (email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.listings
where posted_by in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.units
where building_id in (select id from public.buildings
  where created_by in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%'));
delete from public.buildings
where created_by in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.notifications
where user_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.notification_settings
where user_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
-- H5: the test accounts' own details for rental agreements (DMP forms and agreements go with their tenancy).
delete from public.landlord_details
where user_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%');
delete from public.moderation_actions
where listing_id is null
  and (user_id is null or user_id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%'));
update public.profiles set trust_level = 0, is_banned = false
where id in (select id from auth.users where email like 'housemanagerbd+%@gmail.com' and email not like 'housemanagerbd+demo%')
  and id not in (select id from auth.users where email like 'housemanagerbd+admin%');

-- What is left on the whole database
select (select count(*) from public.buildings) as buildings_left,
       (select count(*) from public.listings) as ads_left,
       (select count(*) from public.rental_requests) as requests_left,
       (select count(*) from public.tenancies) as tenancies_left,
       (select count(*) from public.notifications) as notifications_left,
       (select count(*) from public.rent_payments) as receipts_left,
       (select count(*) from public.maintenance_requests) as maintenance_left,
       (select count(*) from public.rent_charges) as bills_left,
       (select count(*) from public.tenant_dmp_forms) + (select count(*) from public.tenancy_agreements)
         + (select count(*) from public.landlord_details) as papers_left,
       (select count(*) from public.building_notices) + (select count(*) from public.building_alerts) as board_left;
```

Expected the first time (before any demo account exists): `0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0`. Later runs leave the demo accounts' rows, so the numbers are the demo data.

Query B is safe to run again (after each test or E2E run). Its admin overview clean-up also removes "Recent decisions" rows whose ad was deleted.

H2 (rent ledger and receipts) added the first step and the `receipts_left` column. Receipts are never deleted by the app, so the clean-up deletes the test tenancies' receipts itself, before the tenancies. The `rent_received` and `rent_receipt_voided` notifications go with the requests and notifications. Each building's receipt numbering (`private.rent_receipt_counters`) goes with its building, so a demo building's receipt book still starts at 1.

H3 (maintenance requests) added the second step and the `maintenance_left` column. A tenancy with maintenance requests cannot be deleted either, so the clean-up deletes the test tenancies' requests (and with them their updates) before the tenancies. The `maintenance_new` and `maintenance_updated` notifications go with the requests and notifications.

H4 (bills and dues) added the `bills_left` column (bill and discount lines on every tenancy left). No new step is needed: H4's tables (`rent_charges`, `rent_changes`, `rent_due_days` and the sent reminders) go with their tenancy when the tenancy is deleted. The `rent_dues_changed` and `rent_due_reminder` notifications go with the requests and notifications. Query B needs the H4 migration to have run (the `bills_left` column reads `rent_charges`); before it, leave that last line out.

H5 (DMP form and rental agreement) added the `landlord_details` step and the `papers_left` column (DMP forms, agreements and members' own agreement details left). DMP forms and agreements go with their tenancy when the tenancy is deleted; a member's own details (father's name, encrypted NID, address) belong to the account, so the clean-up deletes the test accounts' rows itself. The `tenancy_papers` notifications go with the requests and notifications. Query B needs the H5 migration to have run (the new step and column read its tables); before it, leave those lines out.

H6 (notice board and emergency alerts) added the `board_left` column (notices and emergency alerts left). No new step is needed: notices and alerts go with their building (and a rent change notice, the tenants' read marks and an alert's list of members with their tenancy) when the clean-up deletes the test tenancies and buildings. The `building_notice` and `building_alert` notifications go with the notifications. Query B needs the H6 migration to have run (the `board_left` column reads its tables); before it, leave that line out.

Then by hand: **Storage**, bucket **tenant-docs**: delete every folder (tenant photos from tests), and since H3 bucket **maintenance-photos**: delete every folder whose name is a test account's user id (photos of test maintenance requests; leave a demo tenant's folder if the demo has one). The photo files of deleted ads stay in **listing-photos**; they are no longer linked anywhere, so they do no harm (you may delete the old folders by hand).

Afterwards the search page and the map are empty. The sitemap catches up within an hour.

## 3. Demo accounts

Sign up on the live site (https://house-manager-rho-eight.vercel.app/bn) with email and password, and confirm each account from the project Gmail. Then fill **প্রোফাইল** (Profile): name and a mobile number.

| Account | Name | Sign-up choice | Role in the demo |
|---|---|---|---|
| housemanagerbd+demo.owner1@gmail.com | Abdul Karim | host | owner, 2 flats in Mirpur 10 |
| housemanagerbd+demo.owner2@gmail.com | Nasreen Akter | host | owner, a room and a mess in Pallabi |
| housemanagerbd+demo.caretaker@gmail.com | Jamal Uddin | host | caretaker of a building in Mirpur 11 |
| housemanagerbd+demo.tenant@gmail.com | Tanvir Ahmed | host | tenant who sublets a room in Shewrapara |
| housemanagerbd+demo.seeker1@gmail.com | Rafiq Hasan | seek | the seeker used live in the demo |
| housemanagerbd+demo.seeker2@gmail.com | Sumaiya Rahman | seek | sends one request before the demo, so an inbox is not empty |

Rules that keep the ads out of the review queue later:

- Every account gets its own mobile number, used by no other account and on no other ad (or the "phone of another member" check sends the ad to review). A teammate's own number with their permission, or a made-up number. Only logged-in members see it, 20 numbers a day at most.
- No phone numbers in titles or descriptions, and no words such as "broker" or "commission".
- Every ad needs 4 photos (at least 600 px on the shorter side) that no other ad uses. Best: your own photos of rooms (no people, no house number plates). Otherwise free-licence pictures (Unsplash, Pexels).

The admin account housemanagerbd+admin1 stays a test account and approves the ads.

## 4. Buildings and ads

Log in as each host account: **আমার সম্পত্তি** (My properties), add the building (pick the role below), add the unit, then **বিজ্ঞাপন দিন** (Post an ad). Use a made-up road address and a pin in the right area.

| # | Account | Building, area | Role | Unit | Ad type | For | Rent (taka) | Advance |
|---|---|---|---|---|---|---|---|---|
| 1 | demo.owner1 | Karim Villa, Mirpur 10 | আমি এই ভবনের মালিক | 3A: flat, floor 3, 3 bed, 2 bath, 1250 sq ft | Flat | Family | 22,000 | 2 months |
| 2 | demo.owner1 | Karim Villa, Mirpur 10 | (same building) | 6B: flat, floor 6, 2 bed, 2 bath, 950 sq ft | Flat | Family, Job holder | 16,500 | 2 months |
| 3 | demo.owner2 | Nasreen Manzil, Pallabi | আমি এই ভবনের মালিক | R1: room, floor 2 | Room | Bachelor (female), Student | 7,000 | 1 month |
| 4 | demo.owner2 | Nasreen Manzil, Pallabi | (same building) | M1: mess room, 4 beds | Mess seat, 2 seats | Bachelor (female), Student | 3,800 a seat | 1 month |
| 5 | demo.caretaker | Green View Tower, Mirpur 11 (lift, generator, parking, security guard) | আমি মালিকের হয়ে দেখাশোনা করি (কেয়ারটেকার), owner: Mosharraf Hossain | 7C: flat, floor 7, 3 bed, 3 bath, 1450 sq ft | Flat | Family | 28,000 | 2 months |
| 6 | demo.tenant | Rahman Bhaban, Shewrapara | আমি এখানে ভাড়া থাকি এবং একাংশ সাবলেট দিতে চাই | 4B: flat, floor 4 | Sublet (one room), with the owner's permission ticked | Job holder, Bachelor (male) | 6,500 | 1 month |

Titles and descriptions (copy them as they are):

1. **মিরপুর ১০-এ পরিবারের জন্য ৩ রুমের ফ্ল্যাট**: মেট্রো স্টেশন থেকে হেঁটে ৮ মিনিট। দক্ষিণমুখী, আলো-বাতাস ভালো। গ্যাসের লাইন আছে, পানি সারাদিন থাকে।
2. **মিরপুর ১০-এ ২ রুমের ছিমছাম ফ্ল্যাট**: ছোট পরিবার বা চাকরিজীবীদের জন্য। বাজার আর স্কুল কাছেই। বিদ্যুৎ প্রিপেইড মিটার।
3. **পল্লবীতে ছাত্রী বা চাকরিজীবী নারীর জন্য একটি রুম**: পরিবারের সঙ্গে থাকা যাবে, আলাদা বাথরুম আছে। রাত ১০টার মধ্যে ফিরতে হবে।
4. **পল্লবীতে ছাত্রী মেসে ২টি সিট খালি**: রান্নার লোক আছে, খাবার খরচ আলাদা। ওয়াইফাই আর ফিল্টার পানি আছে।
5. **মিরপুর ১১-তে লিফট ও জেনারেটরসহ ৩ রুমের ফ্ল্যাট**: গাড়ি রাখার জায়গা আর ২৪ ঘণ্টা নিরাপত্তাকর্মী আছে। সার্ভিস চার্জ আলাদা।
6. **শেওড়াপাড়ায় চাকরিজীবীর জন্য একটি রুম সাবলেট**: মালিকের অনুমতি আছে। মেট্রো স্টেশন কাছে। রান্নাঘর ভাগ করে ব্যবহার করতে হবে।

Each account's first ad waits for review: log in as housemanagerbd+admin1, **অ্যাডমিন**, **যাচাইয়ের সারি** (Review queue), open the ad and approve it. Ads 2 and 4 then go live straight away if no check stops them; otherwise approve them the same way.

Then, as demo.seeker2: send a request for ad 1 (so Abdul Karim's inbox has one new request).

## 5. Check the demo data

```sql
-- Query C: the demo ads
select u.email, b.name as building, un.label as unit, l.listing_type, l.title, l.status, l.monthly_rent,
       (select count(*) from public.listing_photos ph where ph.listing_id = l.id) as photos,
       (select count(*) from public.listing_photos ph where ph.listing_id = l.id and ph.width is null) as photos_without_size
from public.listings l
join public.units un on un.id = l.unit_id
join public.buildings b on b.id = un.building_id
join auth.users u on u.id = l.posted_by
order by u.email, l.created_at;
```

Expected: 6 rows, all `active`, photos 4 or more, photos_without_size 0. Then open the live search page: 6 ads, 4 markers on the map (Mirpur 10, Pallabi, Mirpur 11, Shewrapara).

## 6. Before the demo day

- On 9 or 10 December: as demo.owner1, add visit times on ad 2 for 11 December (for example 1 to 2 pm), so the seeker can book one in the demo.
- Rehearse the whole flow with the test accounts (N, M1, or the E2E flow test in F12.md 7.2), never with the demo accounts. Then run Query B and empty **tenant-docs** again.
- In the demo, demo.seeker1 runs the live flow on ad 2 (request, shortlist, message, visit, offer, accept). Ad 2 is rented after that. To show it again later, demo.owner1 re-lists it from **আমার বিজ্ঞাপন** (My ads).
- Ads expire 30 days after they go live (early January). If the final defense is later, renew them from **আমার বিজ্ঞাপন**.
