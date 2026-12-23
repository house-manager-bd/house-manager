# PROJECT_PLAN.md
Project: House Manager (Part 1: TO-LET)
Version: 0.2 (buildings and units added so TO-LET feeds House Manage)
Date: 2026-10-03
Type: University project (CSE 400, Software Development IV, Fall 2026, BUBT), planned to grow into a production product
Main reference: Bari Bhara Blueprint

## 1. Summary
House Manager is a broker-free rental platform for Bangladesh. Part 1, TO-LET, lets owners, caretakers and subletting tenants post rental ads, and lets people find them and send rental requests. Ads are attached to units inside the landlord's buildings, which are entered once. When a landlord confirms a tenant, a tenancy is created for that unit, and that is where Part 2, House Manage, begins.

MVP goal: a landlord in Mirpur posts an ad, a tenant finds it through search or the map, sends a request, they talk in a message thread, the landlord makes an offer, the tenant accepts with NID details, and a tenancy is created.

### 1.1 Scope of this plan
- In scope: everything in TO-LET, from sign-up to tenancy creation.
- Out of scope: House Manage (rent ledger, receipts, utilities, maintenance, agreements, DMP form export), online payments, phone OTP, the mobile app. Since 2026-12-01 House Manage is in scope for the course too (the registered title says "from TO-LET to Tenancy"); its plan and what is built are in section 1.11.
- Shared with House Manage: `buildings`, `units` and `tenancies`. TO-LET creates them, House Manage builds on them (section 1.9).
- Geography: the data model covers all of Bangladesh (division, district, thana, area). Seed data and testing focus on Mirpur.

### 1.2 Users and roles
There is one kind of account. What a person can do depends on what they are doing, not on a role picked at sign-up.

| Role | Who | Can do |
|---|---|---|
| Visitor | Anyone, no account | Browse ads, search, filter, see the map with approximate pins |
| Member | Anyone with an account | Everything a visitor can, plus see exact address, reveal phone, save ads, report ads, post ads, send requests |
| Advertiser | A member who posted an ad | Manage that ad and the requests it receives |
| Seeker | A member who sent a request | Track that request, chat, accept an offer |
| Admin | Team members with `is_admin = true` | Review queue, handle reports, hide ads, ban users |

Examples:
- Rahim rents a flat in Mirpur 10. He sends requests for a bigger flat (seeker), and he also posts his spare room as a sublet (advertiser). With one account he does both.
- Karim owns a building in Pallabi and rents out every flat in it, while he himself lives as a tenant in Uttara. He is a landlord through his building and a tenant through his own tenancy, on the same account.

With separate landlord and tenant accounts, both would need two emails.

**Mode switch, so each person only sees what they use.** Sign-up asks one question: "Find a home" or "Rent out my property". That sets `default_mode` (seek or host) and which dashboard opens. Seekers see only search, requests, saved ads and, later, their rent and building community. Landlord menus (My properties, My ads, requests inbox) appear once a person adds a building or switches to landlord mode from the menu. A tenant who wants to sublet gets a short "Sublet a room" flow tied to their own tenancy, without the full landlord dashboard.

Advertisers say who they are when posting (`posted_as`):
- `owner`: the property owner.
- `caretaker`: posting for the owner. Either the owner added them as a building manager, or, if the owner is not on the platform, they enter the owner's name.
- `tenant_sublet`: a tenant subletting part of their flat. Must tick "I have the owner's written permission to sublet" (agreement template clause 11). If their own tenancy is on the platform, the ad attaches to their unit. If not, they add the building and unit themselves, and the building stays unclaimed until the owner joins.

Brokers are not allowed. This is enforced by policy, auto-checks and reports (section 1.6).

### 1.3 Listing types (first release)
- `flat`: a whole flat. Family or bachelor is set by `tenant_types`.
- `room`: a single room in a flat.
- `sublet`: part of a flat shared with the current family or tenant.
- `mess_seat`: a seat in a mess room. `open_slots` is the number of seats this ad offers.

Tenant types (multi-select): `family`, `bachelor_male`, `bachelor_female`, `student`, `job_holder`.

Later: commercial (shop, office), garage or parking, female hostel.

### 1.4 The request flow
This is the core of TO-LET and the bridge to House Manage.

| Status | Meaning | Who moves it |
|---|---|---|
| `pending` | Tenant sent a request | Tenant |
| `shortlisted` | Landlord is interested. Tenant's phone is now shared | Landlord |
| `offered` | Landlord offers the place to this tenant. Valid for 48 hours | Landlord |
| `confirmed` | Tenant accepted and submitted NID details. Tenancy created | Tenant |
| `declined` | Landlord said no, or the place was filled | Landlord or system |
| `withdrawn` | Tenant cancelled | Tenant |
| `expired` | No action for 14 days, or the offer passed 48 hours | System |

Rules:
- One open request per tenant per listing.
- A tenant can have at most 10 open requests at a time (anti-spam).
- A landlord can shortlist many requests but can have only as many open offers as `open_slots` (1 for a flat, more for mess seats).
- On confirm, in one database transaction: the tenancy is created for the unit, `open_slots` goes down by one, and if it reaches zero the listing becomes `rented`, the unit becomes `occupied`, and every other open request is declined with a polite automatic message.
- Both sides confirm. The landlord offers, the tenant accepts. Neither can create a tenancy alone.

As built in F6: requests can be sent only for live ads, by members who are not banned and have a name and a mobile number on their profile (the landlord needs both). The form asks who will live there (family, bachelor male, bachelor female), how many people (at most the ad's maximum, and at most the seats on offer for a mess), occupation, a move-in date between today and a year ahead, and an optional message. Besides one open request per ad and 10 open requests, a member can send at most 20 requests in 24 hours (so withdrawing and sending again cannot flood landlords), and cannot ask again for an ad whose landlord declined them. The ad's poster and the managers of its building answer requests; admins can read requests but never answer them. Shortlisting works only while the ad is live and the member is not banned; declining needs a reason (the place is no longer available, a different kind of household, the move-in date does not suit, or another reason with a note), and the member sees it in their own language. A banned member can still withdraw, and a banned landlord can still decline: closing a request shares nothing. Since F10, a new or shortlisted request with no step and no message for 14 days closes (the scheduled job), both sides are told, and the member can send a new request.

As built in F7: every request has one message thread on its page (`/dashboard/requests/id`), shared by the seeker and the ad's landlord side (the poster and the building's managers, who see each other's messages and are named in the thread). Nobody else can read it, admins included. The thread shows the request's own message first and the request's steps (sent, shortlisted, declined, withdrawn) at the time they happened. Messages can be written while the request is new or shortlisted (and offered or confirmed, from F8); declined, withdrawn and expired threads stay readable but closed. Writing pauses while the ad is hidden or rejected, a suspended member cannot write, and the landlord side cannot write to a suspended member. Until the landlord side answers (writes a message or shortlists), the seeker can add at most 3 messages, so a new request cannot become a stream of reminders. Each member can send at most 30 messages in 10 minutes; a message is 1 to 1000 characters of plain text (links are not clickable). New messages and "Seen" marks arrive live through Supabase Realtime, and pages also catch up on focus and every 15 seconds while the connection is down. Opening a thread marks the other side's messages as read; the unread number shows next to **Messages** in the menu (both modes, live), on the dashboard, on request cards and per ad in the requests inbox. The **Messages** page lists every conversation, newest first.

As built in F8: the landlord side (the poster or a manager of the building) makes an offer on a shortlisted request while the ad is live and neither side is suspended: monthly rent, advance (at most 12 months of the offered rent; above one month the form shows the Section 10 warning), a move-in date between today and a year ahead, and an optional note. The form starts from the ad's rent and advance (the seat rent times the people, for a mess) and the member's move-in date. The offer is valid for 48 hours. Open offers on an ad never hold more places than the ad has left: a request takes one place on a flat, room or sublet, and one seat per person on a mess, so on confirm `open_slots` goes down by the request's seats, not always by one. The landlord side can take an offer back (a decline with a reason), and the member can turn it down (a withdrawal). The member accepts on the request's page with their NID number (10, 13 or 17 digits, Bangla digits accepted), a current photo (shrunk in the browser to 800px and uploaded to the private `tenant-docs` bucket), their permanent address and a consent tick. The server encrypts the NID number (AES-256-GCM, with a key that lives only on Vercel, bound to the request and the member), and `accept_offer` saves it with its last 4 digits, checks that the photo is the member's own upload for this request, creates the tenancy and, when no place is left, marks the ad rented and the unit occupied and declines every other open request with the "no longer available" reason, which each member reads in their own language (there is no separate message). Accepting also needs the ad to be live: a hidden ad may be a scam, so no NID goes to it. After confirming, both sides see the tenancy's terms and the exact address with the unit; the tenant sees the ad's contact number; the landlord side sees the tenant's photo (through a 10 minute link), permanent address and NID number (the last 4 digits, and the full number on **Show**, decrypted on the server). An offer past 48 hours counts as expired at once in every read and is written as expired the next time anything touches that ad; the member can then send a new request. The other side's open page updates live (the `rental_requests` table joins the Realtime publication), the seeker's menu shows offers to answer next to **My requests**, and both dashboards count offers and confirmed places. Cancelling a confirmed tenancy is not built yet (section 11).

As built in F10: the poster manages a published ad from **My ads** and from the ad's own page. **Edit** opens the posting steps for a live ad (paused or not): text, costs, tenants, contact number and photos change at once, while the ad type and the sublet permission stay as they are and a live ad keeps at least 4 photos. The automatic checks (section 1.6) run again for what changed (the words and numbers in the text when the text changed, the rent check when the rent changed, the phone checks when a number changed, another member's photo when a photo was added, and "new member" always); a flag an admin has not seen on that ad before sends it back to the review queue, while flags an admin already approved do not. Open offers keep their places, so a mess cannot drop below the seats they hold. **Pause** keeps the ad's link, requests, messages, shortlists, offers and acceptances working, but takes it out of search and the map, stops new requests, and hides the phone from members without a request on it. An ad expires 30 days after it went live (reminder 3 days before, a notice when it expires, in the app and by email); **Renew** gives 30 more days in the last 7 days, or up to 30 days after expiry if the unit is still free (a renewed ad goes straight back live). **Mark as rented** (a tenant found outside the site) makes the ad rented and the unit occupied, and declines every open request with the "no longer available" reason; an offer already past 48 hours is written as expired instead. **Re-list** turns a rented or expired ad into a new draft for the same unit with its details filled in and its photos copied by the server (storage files cannot be copied from SQL), marking a rented unit vacant on the way; a unit with an active tenancy on the site waits for House Manage. **Mark as vacant** on My properties does the same for a unit alone. A draft that has requests (a live ad taken back from review) cannot be deleted. The building's owner invites caretakers by email from the building's page; the invitation waits for a member with that confirmed email, now or after they sign up, who accepts or declines it on **My properties** (the owner is never told whether the email belongs to a member, and no email goes to an address that is not a member). The owner removes a caretaker and a caretaker can leave; their ads in the building, the tenancies made through them and the ads' contact number pass to the owner, so they no longer see the seekers' and tenants' details. Members save live ads with a heart on search results or **Save** on the ad page (at most 200); **Saved ads** shows each as a card while it is live or paused, and only its title and area once it is rented. A scheduled job (`private.run_scheduled_jobs()`, run by Supabase Cron every 10 minutes, SETUP.md 8.9, or by an admin with **Run now**) writes expired offers, closes stale requests, reminds and expires ads, deletes read notifications older than 90 days and finished email rows older than 30 days, and asks the site to send waiting emails through `pg_net` and a cron secret.

As built in F11: the ad's landlord side (the poster and the building's caretakers) adds visit times to a live ad (paused or not) on **Visit times** (`/dashboard/ads/id/viewings`, linked from **My ads**, the ad's requests and the ad's page): a day from today up to 14 days ahead, from and until (Dhaka time, between 7 am and 10 pm), and how long one visit takes (15, 20, 30, 45 or 60 minutes). The form shows the times it will add; at most 12 are added at once, an ad has at most 40 coming up, times never overlap, and the first one starts at least an hour from now. Each time is for one visit. Members whose request is shortlisted, or who have an offer, and who have no visit coming up, are told once (until they open the notice). Such a member books a free time on the request's page, up to 1 hour before it starts (a time someone else took meanwhile is refused); the page then shows the visit with the building's address and a Google Maps link, and the safety line about seeing the place before paying. A request has one coming visit: booking another time moves it (at most 5 bookings a day per request). The member can cancel until the visit starts; the landlord side can remove a time until it starts, and a member who booked it is told and picks again. The landlord side sees who booked each time on **Visit times**, on the request's page, in the requests list, on **My ads** and on the dashboard (**Coming visits**, for both sides). When a request closes (declined, withdrawn, expired, or declined automatically because the place is taken), its coming visit is freed; withdrawing a shortlisted request with a visit tells the landlord side, while the other closings already notify. A confirmed tenant keeps their visit. Visits on an ad that is hidden or rejected stay, without the address, with a note to check with the landlord first, and nobody can book new ones. Both sides get a reminder 3 hours before the visit (the scheduled job; none for a visit booked less than 3 hours ahead). A request with a visit coming up, or one in the last 14 days, does not close under the 14 day rule. Free times are deleted a day after they end, booked ones after 90 days.

### 1.5 What is shared, and when
Personal data is shared in stages. A fake ad must not be able to collect NID numbers from dozens of applicants, and the Personal Data Protection Act 2026 asks for minimum collection with consent.

| Stage | Tenant shares | Landlord shares |
|---|---|---|
| Visitor browsing | nothing | Photos, rent, costs, area, features, rules, approximate pin |
| Logged in | nothing | Exact address, exact pin, phone (reveal button, rate-limited) |
| Request sent | Name, profile photo, household type, number of members, occupation, move-in date, message | nothing new |
| Shortlisted | Phone number | nothing new |
| Offer accepted | NID number, a current photo, permanent address, consent tick | nothing new |

Storage rules:
- The NID number is encrypted on the server before it is saved. Only the last 4 digits are stored in plain text, for display.
- No NID card image is stored.
- The tenant photo goes to a private storage bucket that only the tenant and that landlord can read (since F8: the ad's poster and the building's caretakers, through links that work for 10 minutes; admins cannot).
- If a tenancy is cancelled before it starts, the NID data is deleted (cancelling is not built yet, section 11).
- The remaining DMP form fields (previous address, family members and so on) are collected later in House Manage.

### 1.6 Moderation
Manual review of every ad does not scale, and fake or broker ads are the main problem the Blueprint describes, so moderation works in layers. The team only looks at what the layers flag.

1. **Automatic checks on submit:** required fields, at least 4 photos, duplicate detection (the unit already has an active ad, or the same photo hash appears on another ad), one phone number used on more than 3 active ads (broker signal), banned words (for example "commission", "কমিশন", "দালাল"), rent far outside the area's usual range.
   As built in F5: missing fields and photos refuse the ad; every other check is a flag that sends it to the queue. Copied photos count when the other ad is in another building or by another member. The phone check counts buildings, not ads (live ads in 4 or more buildings), so an owner with many flats in one building is not flagged; a number that another member uses on an ad or profile is also a flag. A mobile number written in the title or description is a flag (it gets around the 20 a day reveal limit). Rent is compared with the median of 5 or more live ads of the same type in the area, then the thana (below 40% or above 3 times), and with fixed bounds when there are too few ads. Words live in the `moderation_words` table, so the team can change them in the SQL Editor.
2. **Trust levels:** a new member is level 0, so their first ad goes to the review queue. After one approved ad with no upheld reports they become level 1, and their ads publish directly. Flagged ads always go to the queue. An upheld report (an admin takes the ad down) sets the member back to level 0, and a rejected ad that is sent in again is always checked again.
3. **Community reports:** reasons are broker, fake, already rented, wrong info, discriminatory, offensive, other. Three reports from different members hide the ad until an admin checks it. One report per member per ad, at most 10 reports per member a day; "other" needs a few words.
4. **Admin queue:** approve, reject with a reason, hide, restore, ban. As built in F5: pages at `/admin` (overview, review queue with a Hidden tab, reports, members), and the same buttons in an admin panel on each ad page. Restoring an ad also dismisses its open reports; taking it down (reject) upholds them. A ban needs a reason, hides the member's live ads and rejects their waiting ads; lifting it leaves the ads hidden until an admin restores them. Admins cannot approve or restore their own ads, ban themselves or ban another admin. The poster can take a waiting or rejected ad back to a draft to change it. Since 2026-12-23 every admin (except the ad's poster) gets a notification in the app and by email when an ad enters the queue (`ad_needs_review`), and it is marked read for all of them once one admin decides.

In the coursework version, the five team members are the admins. At scale, a small moderation team works the queue. A later B2B route: housing societies or building committees (residential areas such as Mirpur DOHS) get an organization account, and the ads they verify get a "society verified" badge. That spreads verification work to people who actually know the buildings.

### 1.7 Monetization (production, not built now)
- Free for tenants, always.
- Free basic ads for landlords.
- Revenue later: featured or boosted ads paid by bKash, a House Manage subscription for landlords above a set number of units, a paid verification badge (NID verified owner), and housing society partnerships.
- No commission on rentals. Bproperty's commission-heavy model failed in this market (Blueprint, Part B).
- The only data model hook needed now: `is_featured` and `featured_until` on listings.

### 1.8 Local rules built into TO-LET
- If `advance_months` is above 1, the form shows a warning that Section 10 of the Premises Rent Control Act 1991 allows one month, with a link to a rights page. The ad can still be posted, because the market differs.
- Sublet by a tenant requires the permission tick. A caretaker must name the owner.
- A bilingual "Know your rights" page summarises the Act, marked as general information, not legal advice.
- Ads cannot require a religion, caste or ethnicity. There is no field for it, and "discriminatory" is a report reason.
- A consent tick is required before NID details are submitted.

### 1.9 Built for House Manage
House Manage will be planned separately, but TO-LET is built so it plugs straight in.

- **Roles come from relationships.** A person is a landlord through the buildings they own or manage, and a tenant through their tenancies. Anyone can be both at once.
- **Properties are entered once.** A landlord adds a building (address, pin, gas, facilities, house rules) and its units (flats, rooms, mess rooms) the first time they post. Every later ad picks from that list. House Manage's "My properties" dashboard uses the same records, so a landlord with three buildings never types an address twice.
- **Ads belong to units.** A unit can have one active ad at a time. When a tenancy is confirmed, the unit becomes occupied. When a tenancy ends in House Manage, the unit becomes vacant again and the landlord re-lists it in one click, with the old details and photos pre-filled.
- **House rules live on the building.** Every ad in that building shows them, and House Manage later shows them to its tenants.
- **Building community is possible because everyone points to one building record.** Tenancies point to units, units point to buildings, so the members of a building are its owner, its managers (caretakers) and its active tenants.
- **Caretakers are building managers.** An owner adds a caretaker to a building. The caretaker can post ads now and manage tenants later.

Planned House Manage modules, for its own planning round:
- My properties dashboard (buildings, units, vacancy)
- Tenants per unit, with DMP form data and export
- Rent ledger, utilities, and Section 13 receipts
- House rules, notices, agreements
- Maintenance requests
- Building community: notice board, group chat, help posts, emergency alerts

### 1.10 Notifications (as built in F9)
Members hear about the steps that need them, in the app and by email (FR29).

| What happened | Who is told |
|---|---|
| A member sent a request | The ad's landlord side (poster and the building's managers) |
| The landlord shortlisted the request (the phone is now shared) | The member |
| The request was declined, by the landlord or automatically because the place is taken | The member, with the reason |
| An offer arrived, with its rent and its 48 hour deadline | The member |
| The landlord side took the offer back | The member, with the reason |
| The member accepted, so the tenancy is confirmed | The landlord side |
| The member turned the offer down | The landlord side |
| Nobody answered the offer in 48 hours | Both sides |
| An admin approved, rejected, hid or restored the ad (or three reports hid it) | The poster |
| The ad expires in 3 days, or has expired (F10) | The poster |
| A new or shortlisted request had no step and no message for 14 days, so it closed (F10) | Both sides |
| An owner invited a member to be a caretaker (F10) | The invited member (no building details, the email may have been typed wrong) |
| The invited member accepted or declined (F10) | The owner who invited |
| The owner removed a caretaker, or a caretaker left (F10) | The caretaker, or the building's owners |
| The landlord side added visit times (F11) | Shortlisted members (and members with an offer) without a visit, once until they open it |
| A member booked a visit, or moved it to another time (F11) | The landlord side |
| A member cancelled a visit, or withdrew a shortlisted request with a visit (F11) | The landlord side |
| The landlord side removed a booked time (F11) | The member |
| A visit starts in 3 hours (F11, the scheduled job) | Both sides |

Nobody is told about their own action, and withdrawing a new or shortlisted request tells nobody (it simply leaves the inbox). A suspended member gets the suspension notice, not one notification per hidden ad. Messages keep their own unread number (F7) and do not create notifications.

How it works: triggers on `rental_requests` and `listings` write each notification in the same transaction as the change, so no code path can forget one, and each copies what its text needs at that moment (the ad's title and type, the member's name, the offer's rent and deadline, the decline reason code). The text itself is in `messages/*.json`, so a member reads it in their language: the page in the language they browse in, emails in the language saved on their profile. Free text (a decline note, a rejection reason) is never copied; the notification links to the page that shows it.

In the app, a bell in the header shows the unread number, live through Realtime. The bell opens **Notifications** (`/dashboard/notifications`), newest first, 30 a page. Opening one marks it read and goes to its request, the ad's page (approved, restored) or **My ads** (rejected, hidden). Opening a request's page from anywhere marks that request's notifications read, and **Mark all as read** clears the rest.

By email: every notification also waits in an outbox (`notification_emails`). Right after the action that caused it, the Next.js server (Next.js `after`, so nobody waits) takes up to 20 waiting emails at a time with `claim_notification_emails`, sends them through the project Gmail's SMTP (nodemailer) and records the result. The claim needs the email worker secret, whose SHA-256 hash is in the database (`private.email_worker`), so the app still has no Supabase secret key. Several servers at once never send the same email (skip locked). A failed email is tried again after 5 minutes with the next action, at most 3 times; emails older than 24 hours are dropped. Emails carry no private details (no address, phone or NID), only what happened and a link, plus a note that House Manager never asks for passwords, OTPs or PINs. Members can turn emails off on the Notifications page (the link is in every email); in-app notifications stay.

### 1.11 House Manage (Part 2): plan, and as built in H1 to H6
Planned on 2026-12-04 from the Blueprint (its core modules and its demo benchmark: a landlord onboards a tenant, records rent and utilities, the tenant sees a receipt and raises a maintenance ticket), section 1.9 and the agreement template. Part 2 features are named H1 to H6, so they do not mix with F1 to F12, and are built the same way (one feature per branch and pull request, `docs/testing/H<n>.md`, team testing on the preview, then merge). Every H migration only adds (new tables, columns and functions, safe to run twice), because the dev database also holds the TO-LET demo data, and every H feature extends the clean-up query so its rows are deleted before tenancies.

| Feature | What | When |
|---|---|---|
| H1 | Tenancy pages: Tenants (landlord side), the tenancy page (both sides), My home (tenant), ending a tenancy | Before the pre-defense (2026-12-11) |
| H2 | Rent ledger per tenancy and Section 13 receipts, numbered per building like a receipt book, voided but never deleted | Before the pre-defense |
| H3 | Maintenance requests (category, description, up to 3 photos, urgent or normal; open, in progress, done or declined) | Planned for the final defense; started early on 2026-12-06: merged before the pre-defense if team testing passes by 2026-12-08, otherwise on 2026-12-12 |
| H4 | Monthly bills and dues (utility and service charge lines next to rent, arrears, a due reminder, a collection summary per building) | Planned for the final defense; brought forward on 2026-12-07: team testing on 2026-12-09 and 10, merged before the code freeze (evening of 2026-12-11) if it passes by the evening of 2026-12-10, otherwise after the pre-defense (now 2026-12-13) |
| H5 | The remaining DMP tenant form fields, a print-ready DMP form and a rental agreement filled from the tenancy | Final defense; built on 2026-12-13 after the pre-defense, its migration on dev from 2026-12-14 |
| H6 | Building notice board and emergency alerts to everyone in a building | Final defense; built on 2026-12-13 right after H5's merge, at Sifat's request |

If time runs short, the last ones (H6, then H5) move to future work. Later, not for the course: help posts and group chat for a building, the tenant's "I paid" claim with a transaction ID for the landlord to approve, adding a current tenant who did not come through an ad (tenancies would need `listing_id` and `request_id` to become optional), online rent through bKash or Nagad, SMS reminders, PDF downloads, landlord reports with charts, and an advisory standard rent calculator.

As built in H1: the landlord side of a tenancy is the same as for requests: the ad's poster and the managers of its building (owner, caretakers, and whoever added the building), so a subletting tenant is the landlord of their sub-tenant. **Tenants** (`/dashboard/tenants`, in the landlord mode menu) lists every tenancy made through those ads, grouped by building and unit, with the tenant's name and photo, household and people, rent a month and since when, and per building the number of tenants and the rent in total; tabs **Active** and **Ended**. Each tenancy has its own page (`/dashboard/tenancies/id`) for the tenant and the landlord side only (everybody else, admins included, gets "page not found", because it shows phone numbers and the exact address): the unit and building with the exact address, the rent, advance, move-in date and people (the tenancy's own terms from the offer), the other side's name and mobile number (the tenant gets the ad's contact number, as on the request page since F8; the landlord side gets the tenant's own number, household and occupation), the building's house rules and the ad's extra rules, and links to the request's thread (where the NID and photo shared on accepting stay, F8) and, for the landlord side or while the ad is live, the ad. **My home** (`/dashboard/home`) is in the menu while the member holds an active tenancy, in both modes (a landlord may rent elsewhere): with one active tenancy it shows that tenancy in full, with several a card for each, and earlier tenancies below; the dashboard shows a **My home** card. On **My properties**, a unit rented through the site has **View tenancy** (or **View tenants** on a mess room with several tenants), and the request page's tenancy card links to the tenancy page. The landlord side ends a tenancy on its page (`end_tenancy`): the last day (a Dhaka date from the day the tenancy was confirmed, or its move-in date if earlier, up to today), a reason from a fixed list (the tenant moved out, the agreement period ended, both agreed, rent not paid, the owner needs the place, the agreement or house rules were broken, the tenant never moved in, another reason) and a note of up to 500 characters (needed for another reason; the tenant reads it on the page, never in a notification or email). The form notes that it only records the end, and that Section 18 of the Act limits eviction. In one transaction, the tenancy is ended (`ended_on`, `end_reason`, `end_note`, `ended_by`, `ended_at`), the unit becomes vacant once no active tenancy is left on it, a live (or paused or hidden) mess ad on the unit gets the seats back up to the beds that are free, and the tenant is told in the app and by email (`tenancy_ended`, with the building, unit, date and reason; it opens the tenancy page). The poster or a manager then re-lists the unit with F10's **Re-list**, also offered on the ended tenancy's page while no other ad holds the unit. `relist_listing` now lets a rented mess ad be re-listed for the beds that are free while other tenants stay (open seats = free beds); flats and rooms still wait until nobody rents them through the site. Only the landlord side ends a tenancy: a tenant who wants to leave tells the landlord in the request's thread, which stays open after confirming. Ending keeps the NID details (the record of who lived there); cancelling a tenancy before move-in with deletion of the NID details stays open (section 11).

As built in H2: every tenancy has a **rent ledger**, shown under **Rent and terms** on the tenancy page and on **My home**. It has one row per calendar month from the move-in date's month up to this month (up to the last day's month once the tenancy has ended), each with the month's rent (the tenancy's own rent from the offer), what was paid, what is still due, and a state: paid, part paid, due, or overdue once the 15th of the next month has passed (the Act's rule when no other day was agreed; an agreed day per tenancy comes with H4). Above the rows: the rent so far, paid, still due, the advance (paid of agreed), how much is overdue, and how much was paid ahead for later months. The landlord side (the same people as in H1) records a payment on the tenancy page: rent for a month (from the first month up to next month while the tenancy is active, up to its last month once ended; only months with rent still due are offered) or the advance agreed in the offer, the amount (part payments are fine, never more than what is still due, so the ledger never goes negative), the day it was paid (up to today, and not more than 31 days before the tenancy began), how (cash, bKash, Nagad, Rocket, bank or other) and an optional transaction ID or reference (up to 40 characters). Each payment is at once a **receipt** (`record_rent_payment`), numbered per building like the pages of a printed receipt book (1, 2, 3, ... for everyone who manages the building; `private.rent_receipt_counters` holds each building's last number, so two payments at the same moment never get the same number). The names (the tenant; the landlord, which for a caretaker's ad is the owner named on the ad; the person who received it), the building and the unit are written onto the receipt when it is made, so a later change of name never changes an old receipt; the address is read from the building. The receipt page (`/dashboard/receipts/id`, for the tenant and the landlord side only, everybody else, admins included, gets "page not found") is print-ready in Bangla or English: the receipt number, the date paid, the property's address, received from, for (the month's rent or the advance), the amount in figures and in words (crore, lakh, thousand, as on cheques in Bangladesh), how it was paid, the monthly rent, received by (and "on behalf of the landlord" for a caretaker), a signature line for a printed copy, and the line "Receipt for rent received, under Section 13 of the Premises Rent Control Act 1991". **Print or save as PDF** uses the browser's print window; printing shows only the receipt on an A4 page. Receipts are never edited or deleted: the landlord side **voids** a wrong one with a reason (3 to 300 characters, `void_rent_receipt`); it keeps its number with a VOID stamp and the reason, its amount no longer counts, and the right payment is recorded again as a new receipt. The tenant sees the ledger and every receipt (voided ones too) and is told about each new receipt (`rent_received`) and each voided one (`rent_receipt_voided`), in the app and by email; both open the receipt, and neither carries the reference or the void reason (no free text in notifications, F9). The tenant cannot record payments (the tenant's own "I paid" claim stays future work). The end-to-end test records the first month's rent and opens receipt 0001 from both sides. **My home** now stays in the menu once the member has held any tenancy, active or ended (H1 showed it only with an active one), so a former tenant can still reach the ended tenancy and its receipts; the dashboard's My home card still shows only while renting.

As built in H3: the tenant of an active tenancy reports a problem (**Report a problem** in a new **Maintenance** card under the rent ledger, on the tenancy page and on **My home**): one of ten categories (leaks, taps and toilets; water supply or pump; electricity and wiring; gas line or stove; doors, windows and locks; walls, ceiling and damp; lift or generator; insects or rats; stairs, roof and shared areas; something else), **Normal** or **Urgent** (no water, power or gas, a leak, or anything unsafe), a description of 10 to 1000 characters, and up to 3 photos. The photos are made smaller in the browser (longest side 1280 pixels) and uploaded first to a new private bucket, `maintenance-photos`, at `<tenant id>/<request id>/<random id>.webp`, under an id the browser makes for the request; the Storage policies let the tenant upload only into their own folder, only while holding an active tenancy and only before the request is saved, and let the tenancy's two sides read a photo once it belongs to a request (signed links that work for 10 minutes). `raise_maintenance_request` then checks the photos are there and saves the request (sending the same id again returns the saved request, so a lost answer never makes a second one); limits: 10 open requests per tenancy, 5 new ones per tenancy a day. The landlord side (the same people as in H1 and H2: the ad's poster and the building's managers) is told at once (`maintenance_new`, in the app and by email; an urgent one has its own title and a red icon). **Maintenance** (`/dashboard/maintenance`, in the landlord mode menu after **Tenants**, with a number for the requests nobody has answered yet) lists every request on the member's tenancies, one card per building ("2 open, 1 urgent"), urgent and open ones first, on the tabs **Open** (waiting or in progress) and **Closed** (done, declined or withdrawn); the dashboard shows how many are open and how many of them are urgent. Each request has its own page (`/dashboard/maintenance/id`, for the two sides only; everybody else, admins included, gets "page not found"): the status, the category, the unit and building, the description, the photos, for the landlord side the tenant's name and mobile number, and **What happened**: the report and every change after it, with who made it, when, and the note. The landlord side answers there (`update_maintenance_request`): from waiting to **In progress**, **Done** or **Decline**; while in progress also **Add an update** (it stays in progress); a note of up to 500 characters goes with each answer and is needed to decline and for an update. Every answer is kept in `maintenance_updates`, and the tenant is told (`maintenance_updated`: work started, an update, done or declined); neither notification carries the description or a note (no free text, F9), the note is read on the page. The tenant can **withdraw** a request nobody has answered yet (`withdraw_maintenance_request`), which tells nobody (as withdrawing a rental request). Requests can still be answered after the tenancy has ended, but a former tenant cannot report new ones. Opening a request's page marks its notifications read (`mark_maintenance_notifications_read`). The end-to-end test reports an urgent problem with a photo as the tenant and starts work on it with a note as the landlord. The same pull request fixes printing on Chrome for iPhone: Chrome there ignores `window.print()`, so **Print or save as PDF** seemed to do nothing; when no print window opens within about a second (no `beforeprint` event and no switch to print media), a note under the button explains how to print from Chrome's Share menu or from Safari (H5's print pages reuse the button).

As built in H4: every tenancy's money now has a second card, **Bills and dues**, under the **Rent ledger** (on the tenancy page and on **My home**). The landlord side (the same people as in H1 to H3) adds bills to a month, up to 6 at a time and 12 a month (`add_rent_charges`): **Electricity bill** (when the meter is postpaid), **Gas bill**, **Water bill**, **Service charge**, **Other** (with a name of 2 to 60 characters) and a **Discount** (with a reason), which is taken off the month for a part first month or a waived month. Bills go on the months a payment can be recorded for (H2's rule: from the first month up to next month while active, up to the last month once ended). The ad's billing details (electricity, gas, water, service charge) are shown in the form as hints. A wrong line is **removed** (`remove_rent_charge`; kept with who removed it and when). A month's **total** is its rent + bills - discounts (never below zero), and neither a discount nor a removal can bring it below what has already been paid for that month (void the receipt first). The ledger counts each month's total, shows "Rent ..., bills ..., less ..." under a month with bills, and calls a month with nothing left after a discount **Waived**; **Record a payment** (`record_rent_payment`, the same arguments and checks as H2) accepts up to the month's total, so one receipt can cover the rent and the bills. Each new rent receipt keeps the month's lines (rent first, then the bills and discounts), the month's total and what had been paid before it (`rent_payments.month_lines`, `month_total`, `paid_before`), and the receipt page prints them in a box "<month>: what was due" with what is still due after this receipt; a receipt for a full month's rent alone looks as in H2, and the box never changes afterwards. **Change the rent** (`set_rent_change`) sets a new monthly rent from a month on: this month or later, up to 12 months ahead, never the first month, and only after the last month that has rent paid, so a receipt never covers more than its month; setting the same month again replaces it, and setting the rent the month before had removes the change (`rent_changes`). **Set the due day** (`set_rent_due_day`, `rent_due_days`) records the day agreed with the tenant (day 1 to 28 of the same month or of the next month); without one, the Act's 15th of the next month counts (as in H2). A month unpaid after its due day is **Overdue**. The tenant reads everything and is told about every change (`rent_dues_changed`: bills added with the month's new total, a line removed, a rent change, a due day), in the app and by email, never with the typed names; the notifications open the tenancy at the card. On the due day (or up to 3 days later, if the job did not run) the scheduled job reminds the tenant of a month that still has something due (`rent_due_reminder`, once per tenancy and month, `private.rent_due_reminders`), only for active tenancies. **Rent collection** (`/dashboard/collection`, in the landlord mode menu after **Tenants**) shows one month at a time (this month, and earlier ones with the arrows): for all buildings and for each building, what is due for the month (rent and bills), what has been paid for it, what is still due and what earlier months still owe, the money received that month (every receipt dated in it), the building's units (occupied and free, `managed_rent_buildings`), and a row per tenant with the month's state and due day; it is worked out from the same ledgers as the tenancy pages. Because the migration runs on the shared dev database before H4 is merged, it was built to leave the live site's code working: `record_rent_payment` gives exactly the H2 results while a tenancy has no H4 rows, the scheduled job gives the same results as before (plus `rent_due_reminded`), the reminders run only after a switch (`private.app_switches`, `rent_due_reminders`) is turned on after the merge, and the new tables go with their tenancy, so the old clean-up query still works. The end-to-end test adds an electricity bill to the paid month and records it (receipt 0002 with the month's lines). Not in H4 (future work): a receipt for advance money returned, carrying an overpayment into the next month, and bills split across tenants of a building.

As built in H5: every tenancy has a third card, **DMP form and rental agreement** (anchor `#papers`, on the tenancy page and on **My home**), with two boxes. **DMP tenant form**: the Dhaka Metropolitan Police "ভাড়াটিয়া নিবন্ধন ফরম" as published on dmp.gov.bd (important forms, the Tenant Registration Form PDF of 2016, read on 2026-12-13): the photo box, division, thana and the home's address at the top, then its 17 items in the same order, and the date and the tenant's signature at the bottom, with the note that the owner keeps a copy. The tenant of an active tenancy fills in only what the app does not know (`/dashboard/tenancies/[id]/dmp-form/edit`, `save_dmp_form`, `tenant_dmp_forms`): father's name, date of birth (at least 15 years ago), marital status, religion and education (both may stay blank), occupation (from the request, editable) and workplace, email (the account's email offered), an emergency contact (name, relation, mobile, address), the people who live with them (up to 15: name, age, occupation, mobile), a domestic worker and a driver (name, mobile, permanent address), and the previous landlord (name, mobile, the previous home's address) and why they left. Name, mobile, NID, photo and permanent address come from the account and from F8's acceptance; the division (Mirpur for every thana in the location list), thana, area and address from the building; item 16 (present landlord) is the agreement's first party with the ad's number; item 17 is the start date. Not stored, so printed blank for writing by hand: the post code, a passport number, and the NID numbers of the worker and the driver (they are not members and did not consent; decided with Sifat on 2026-12-13). **Rental agreement**: bari-bhara-agreement-template.md part 1, clauses 1 to 17 (and an 18th, "Other terms", when typed), in Bangla or English (the page's language; a language button switches, as on receipts). The landlord side (the same people as in H2 to H4) prepares it (`/agreement/edit`, `save_tenancy_agreement`, `tenancy_agreements`): the term in months (1 to 60; over 12 a note says it may need registration), the three periods the template leaves blank (notice before a rent increase, notice to end the agreement, days to return the advance; empty prints as a blank), who pays electricity (with the meter number), gas, water and the service charge (with its amount; holding tax is always the landlord's), the furniture handed over and other terms; the first time, the utilities start from what the ad said. The parties, the home (building, road, area, thana, unit, floor, size, bedrooms), the rent in figures and words, the due day (H4's agreed day, else the Act's 15th of the next month), the advance and the start date come from the tenancy. When the advance is more than one month's rent, the clause leaves out the template's "not more than one month" sentence and the landlord side sees a warning. The first party is the ad's poster, or the owner named on a caretaker's ad (H2's rule for receipts). A member who is the first party gives their own father's name, NID and address once (`save_landlord_details`, `landlord_details`, per member; the NID encrypted by the app server like F8's, bound to the member's id, optional); for a caretaker's ad the owner's father's name, NID, address and mobile print blank. Both sides read and print both papers (`tenancy_papers()`, no row for admins or strangers); the NID numbers print with only their last 4 digits until **Show NID numbers** is pressed (`?nid=show`, decrypted on the server, F8's rule). The print pages reuse H2's pattern (print:hidden page chrome, A4, the H3 note for Chrome on an iPhone); the DMP form fits one A4 page (also at Safari's 545px print width), the agreement takes about three. The other side is told (`tenancy_papers`: the landlord side when the tenant fills in or changes the form, the tenant when the agreement is prepared or changed; never with typed details), in the app and by email, opening the tenancy at `#papers`; saving the same values again tells nobody. Opening the tenancy page or a paper marks those notifications read. After a tenancy ends both papers can still be printed but not changed. The migration only adds (three tables, one notification type, new functions) and changes no existing function, so the live site's code keeps working before the merge; the new tables go with their tenancy or member, and Query B deletes the test accounts' `landlord_details`. The end-to-end test fills in the form as M1, prepares the agreement as N with N's own details, and checks each side's view and the NID Show button. Not in H5 (future work): a digital signature or an "I agree" step for the tenant, registering the agreement, renewing it (a new term), the landlord's or co-tenants' separate DMP forms, and a server-made PDF.

As built in H6: a new page, **Notices** (`/dashboard/notices`; in the landlord mode menu after **Maintenance**, and in the seeker mode menu after **My home** for anyone who rents through the site; its number counts unread notices and open alerts, red while an alert is open), shows one card per building the member belongs to: the buildings they own, manage or added (the landlord side, as in H1 to H5) and the buildings where they hold an active tenancy. A tenancy page and **My home** also get a **Notice board and emergencies** card (anchor `#board`, while the tenancy is active). **Notices.** The landlord side posts a notice to the building's active tenants, to all of them or to chosen units (`/dashboard/notices/new?building=`, `post_building_notice`): a **general notice** (a title of 3 to 100 and a text of 10 to 2000 characters), or **water off**, **power off** or **gas off** from one Dhaka time to another (at most 72 hours, not over yet, starting at most 12 hours ago and at most 60 days ahead) with an optional note. The tenants it reaches at that moment are written down with it (`building_notice_recipients`), so the landlord side sees **Read by N of M** and who has read it; a tenant's copy is marked read when they open it (`mark_notice_read`). At least one tenant must be reached; 20 notices per building a day. A notice (not a rent change) can be **taken down** (`remove_building_notice`): tenants then see only that it was taken down, and nobody is told. **A rent change notice** goes to one tenancy and changes its rent in the same step (`post_rent_notice`; chosen with Sifat on 2026-12-13): a new monthly rent from the 1st of a coming month (next month up to 12 months ahead, never the first month, and after the last month with rent paid, as H4's `set_rent_change`); when the H5 agreement has a notice period for rent increases, the days from today to that 1st must be at least that many, otherwise any coming month is allowed and the form shows how many days of notice it gives. Bills and dues then uses the new rent from that month, and the tenant is told once (`building_notice`, not H4's `rent_dues_changed`); the notice shows the old and new rent, the month, the days of notice given and the agreement's period. A rent change notice cannot be taken down (the rent is changed again on Bills and dues). Each notice has a page (`/dashboard/notices/[id]`) for the building's landlord side and the tenants it reached (also after their tenancy ends); everybody else, admins included, gets "page not found". **Emergency alerts.** Any member of a building, the landlord side or a tenant of an active tenancy there, sends an alert (`/dashboard/alerts/new?building=`, `raise_building_alert`): fire, gas leak, electrical fault or smoke, flooding or a water leak, a break-in or theft, a medical emergency, someone stuck in the lift, or another emergency, with an optional place (2 to 100 characters) and note (2 to 300). The page starts with **Call 999** (the National Emergency Service: police, fire service and ambulance; the call is free). Everyone in the building at that moment is written down as the alert's members (`building_alert_members`: the landlord side and every active tenant) and told at once (`building_alert`), in the app and by email, and the email goes even to members who turned emails off (the only type that does: `claim_notification_emails` skips the "turned off" rule for it; chosen with Sifat on 2026-12-13). When an alert of the same kind is already open in the building, a second sender joins it and nobody is told twice. A member sends at most 3 alerts per building a day. While an alert is open a **red banner** shows on every dashboard page of every member (`my_open_alerts`), kept up to date through Realtime on notifications and when the window gets focus. On the alert's page (`/dashboard/alerts/[id]`) every member can press **I am safe** (and take it back, `set_alert_safe`; suspended members too), and everyone sees the list of who is safe and who has not answered; the landlord side also sees the tenants' mobile numbers there (the same numbers as on the tenancy pages). The sender or the landlord side **closes** it as **All clear** or **False alarm** with an optional note (`close_building_alert`), and everyone else on the list is told again; an alert nobody closed counts as closed 24 hours after it was sent. The notices page lists each building's alerts of the last 30 days. Notifications and emails never carry the typed title, text, place or note (F9): they say the kind, the building, the sender (and their unit), the times of a cut, or the unit, rent and month of a rent change. The migration only adds (five tables, two notification types, new functions) and changes two existing objects: the notification type check, and `claim_notification_emails` (same arguments and result). The new tables go with their building, tenancy or member, so the clean-up query needs no new step (it gets a `board_left` column). The end-to-end test posts a water notice as N, reads it as M1 (N sees it read), sends a fire alert as M1, and N marks himself safe and closes it as all clear. Not in H6 (future work): editing a notice, notices for a future tenant who moves in later, replies or comments on a notice, help posts and group chat for a building, SMS or push messages for emergencies, and an alert for several buildings at once.

## 2. Stack decision and justification

What this app needs: public ad pages that Google and Facebook can read, relational data (listings, requests, tenancies), login, photo uploads, a light realtime message thread, strict privacy rules, two languages, free hosting, a team of five students, and a backend a future Flutter app can reuse.

- **Frontend: Next.js (App Router) with TypeScript, Tailwind CSS and shadcn/ui.**
  Why: ad pages are rendered on the server, so they show up in Google searches like "flat rent Mirpur 10" and show a proper preview when shared on Facebook, where most Dhaka renters look. The dashboard and admin panel live in the same codebase. It has the most tutorials and examples, which matters for a team of five.
  Rejected: React with Vite as a single-page app (ad pages are invisible to Google and Facebook previews are empty), Astro (built for content sites, this is an app), SvelteKit (smaller ecosystem, the team would learn a new framework).
- **Backend: Supabase, with Next.js server actions for logic.**
  Why: one free service gives Postgres, auth with Google, file storage and realtime. Row Level Security enforces the privacy table in section 1.5 inside the database, so a bug in the UI cannot leak an address or NID. Request state changes run as Postgres functions in one transaction, so the rules in section 1.4 cannot be skipped. Supabase has an official Flutter SDK, so the future app reuses the same backend.
  Rejected: Firebase (Firestore cannot easily combine several range filters such as rent range plus size range, and requests and tenancies are relational), Laravel or Django (need an always-on server, free hosts have cold starts, and auth, uploads and realtime would be built by hand), Express with MongoDB (same extra work, and a document database fits this data poorly).
- **Database: Postgres (Supabase).** Relational data with real foreign keys. `pg_trgm` for fuzzy area and keyword search in both languages. Map search uses a latitude and longitude bounding box with normal indexes, which is enough at Mirpur scale. PostGIS can be added later.
- **Auth: Supabase Auth** with email and password plus Google. Phone OTP later through an SMS provider.
- **Storage: Supabase Storage.** Photos are compressed in the browser to WebP, longest side 1600px, around 250 KB each, before upload.
- **Maps: Leaflet with react-leaflet and OpenStreetMap tiles.** No geocoding API. The landlord drags a pin, which starts at the area's centre.
- **Languages: next-intl,** with `/bn` (default) and `/en` routes and all text in `messages/bn.json` and `messages/en.json`.
- **Hosting: Vercel Hobby,** connected to GitHub. Every pull request gets its own preview link, which is useful for team review.

Free-tier gotchas that affect this project (verify current limits on each provider's page):
- **Supabase pauses a free project after about 7 days without activity.** Open it before every demo and the viva. A weekly GitHub Action that runs one small query is a common fix (done in F12: `.github/workflows/keep-alive.yml`, twice a week, SETUP.md 8.10).
- **Supabase's built-in email sender allows only a few emails per hour.** Sign-up confirmation emails will fail during testing with five people. Connect a free SMTP provider (for example Resend or Brevo) in F1.
- **Supabase free storage is about 1 GB.** At about 1.5 MB per ad after compression, that is several hundred ads, enough for coursework.
- **Vercel Hobby does not allow commercial use.** Move to a paid plan or another host before charging money.
- **Vercel's image optimization has a monthly quota on Hobby** (5,000 transformations, checked 2026-11-30). Photos are already compressed, so most pages serve them directly. Since 2026-11-30 only the listing cards use Next.js image optimization (a phone loaded the full 1600px cover, which held the live search page at 86 in PageSpeed); `next.config.ts` allows only our listing-photos folder, four widths, one quality and a 7 day cache, so each photo has few variants. Check Vercel, Usage, Image Optimization now and then; production needs a paid plan or small copies made at upload.
- **The public OpenStreetMap tile servers do not allow heavy traffic.** Fine for coursework. Switch to a tile provider for production.
- Supabase free allows two projects: use one for development and one for the demo.

## 3. Architecture diagram

```mermaid
flowchart LR
    U["Browser: visitor, member, admin"] -->|HTTPS| N["Next.js on Vercel"]
    N -->|"server components, server actions, RPC"| DB[("Supabase Postgres with RLS")]
    N --> AU["Supabase Auth: email, Google"]
    U -->|"signed upload"| ST["Supabase Storage: listing-photos public, tenant-docs and maintenance-photos private"]
    U -->|websocket| RT["Supabase Realtime: messages, notifications"]
    RT --- DB
    U -->|"map tiles"| OSM["OpenStreetMap tiles"]
    N -->|"emails"| SMTP["Free SMTP provider"]
    DB -.->|"tenancies table"| HM["House Manage module, later"]
```

## 4. Data model

Every table has Row Level Security. Public reads go through the `listings_public` view, which leaves out private columns.

**Location (seeded)**
- `divisions`: id, name_en, name_bn
- `districts`: id, division_id, name_en, name_bn
- `thanas`: id, district_id, name_en, name_bn
- `areas`: id, thana_id, name_en, name_bn, center_lat, center_lng
- Mirpur seed (verify against the DMP thana list): thanas Mirpur Model, Pallabi, Kafrul, Shah Ali, Rupnagar, Darus Salam, Bhashantek. Areas such as Mirpur 1, 2, 6, 7, 10, 11, 12, 13, 14, Kazipara, Shewrapara, Senpara Parbata, Pirerbag, Monipur, Mirpur DOHS, Kalshi.

**People**
- `profiles`: id (same as auth user id), full_name, avatar_url, preferred_locale (bn or en), default_mode (seek or host), is_admin, trust_level (0 or 1), is_banned, created_at. Readable by everyone.
- `profile_private`: user_id, phone, phone_verified. Readable by the user, and by a landlord once that user's request on one of the landlord's ads is shortlisted or later (since F6; withdrawing or declining hides it again).

**Properties (shared with House Manage)**
- `buildings`: id, created_by, owner_id (empty while unclaimed), name (for example "Rahman Villa"), area_id, landmark, approx_lat, approx_lng, total_floors, gas (titas_line, lpg, none), amenities (array: lift, parking, generator, security_guard, cctv, rooftop), house_rules (pets, smoking, guests, gate closing time, rooftop use, plus free text), created_at, updated_at.
- `building_private`: building_id, road_address, house_no, exact_lat, exact_lng, offset_lat, offset_lng (the fixed offset behind the public pin). Readable by logged-in members while the building has an active ad, by the building's managers, and by its active tenants (since F8).
- `building_managers`: building_id, user_id, role (owner, caretaker), added_by, created_at. Since F10 caretakers join through an invitation and can be removed by the owner or leave.
- `building_invites` (F10): id, building_id, email (lower case), invited_by, status (pending, accepted, declined, cancelled), invitee_id, created_at, responded_at. Readable by the building's owners; the invited member sees theirs through `my_building_invites`. Written only by `invite_caretaker`, `cancel_building_invite` and `respond_building_invite`.
- `units`: id, building_id, label (for example "4B", "Room 2", "Mess room 1"), unit_kind (flat, room, mess_room), floor_no, size_sqft, bedrooms, bathrooms, balconies, facing, furnishing, capacity (beds in a mess room, otherwise 1), status (vacant, listed, occupied), created_at, updated_at.
- `nearby_places`: id, building_id, kind (metro, bus_stop, market, school, hospital, mosque, park), name, walk_minutes. Entered once per building, shown on every ad in it.

**Listings (one ad for one unit)**
- `listings`: id, unit_id, posted_by, posted_as (owner, caretaker, tenant_sublet), owner_name (caretaker whose owner is not on the platform), sublet_consent (tenant_sublet only), listing_type (flat, room, sublet, mess_seat), tenant_types (array), title, description, open_slots (default 1, seats for mess_seat; 0 only once the ad is rented, since F8), max_occupants, monthly_rent, rent_negotiable, advance_months, service_charge, electricity (prepaid, postpaid, included), water (included, tenant_pays), gas_bill (included, tenant_pays, empty when the building has no gas), other_charges, extra_rules (on top of the building's house rules), agreement_required, dmp_form_required (default true), available_from, status (draft, pending_review, active, rented, expired, rejected, hidden), rejection_reason, published_at, expires_at (published_at plus 30 days), is_featured, featured_until, view_count, search_text (title and description in compact form for keyword search, filled by the database, since F4), submitted_at (when it was last sent in, orders the review queue, since F5), paused_at (set while the poster pauses a live ad, F10), expiry_reminded_at (the 3 day reminder was sent, F10), relisted_from (the rented or expired ad a draft was re-listed from, F10), created_at, updated_at.
- `listing_private`: listing_id, contact_phone, whatsapp. Readable directly only by the poster and the building's managers. Other logged-in members get the numbers of a live ad through `reveal_contact`, limited to 20 ads a day (since F3).
- `listing_photos`: id, listing_id, storage_path, sort_order, is_cover, width, height, content_hash (duplicate detection). Copied when a unit is re-listed. The first photo (sort_order 0) is always the cover. Visible exactly when the ad is visible. Written only through `add_listing_photo`, `remove_listing_photo` and `reorder_listing_photos` (since F3).

**Requests and tenancy**
- `rental_requests`: id, listing_id, tenant_id, status (section 1.4), household_type (family, bachelor_male, bachelor_female), members_count, occupation, move_in_date, message, offer_expires_at, decline_reason (filled, household, move_in, other), decline_note, shortlisted_at, closed_at, created_at, updated_at, and since F8 the offer: offered_at, offered_by, offer_rent, offer_advance, offer_start_date, offer_note, confirmed_at. Readable by the seeker, the ad's poster and building managers, and admins; written only through the request functions (since F6).
- `messages`: id, request_id, sender_id, body (1 to 1000 characters), created_at, read_at (when the other side opened the thread). Readable only by the two sides of that request: the seeker, and the ad's poster and building managers (not admins). Written only through `send_message` and `mark_thread_read`, and sent live to both sides through the `supabase_realtime` publication (since F7).
- `tenant_verifications`: request_id, tenant_id, nid_encrypted (AES-256-GCM from the app server, `v1:iv:ciphertext:tag`), nid_last4, photo_path (private bucket), permanent_address, consent_at, created_at. Readable only by the tenant and the ad's landlord side (poster and building managers), never by admins. Written only by `accept_offer` (since F8).
- `tenancies`: id, unit_id, listing_id, request_id, landlord_id (the poster, so a subletting tenant is the landlord of their sub-tenant), tenant_id, members_count (seats taken, for a mess), start_date, monthly_rent, advance_amount, status (active, ended, cancelled), ended_at, created_at, updated_at, and since H1 ended_on (Dhaka date), end_reason (fixed codes), end_note, ended_by. Readable by the tenant, the ad's landlord side and admins; created only by `accept_offer` (since F8), ended only by `end_tenancy` (H1). House Manage starts here.

**Trust and engagement**
- `reports`: id, listing_id, reporter_id, reason, details, status (open, upheld, dismissed), resolved_by, resolved_at, created_at. One per member per ad. Readable by the reporter (own reports) and admins (since F5).
- `moderation_actions`: id, admin_id (empty for the system), listing_id, user_id, action (approve, reject, hide, restore, auto_hide, ban, unban), note, created_at. Readable by admins (since F5).
- `listing_flags`: listing_id, flag (new_member, was_rejected, photo_reused, phone_many_ads, phone_other_member, banned_words, phone_in_text, rent_outlier), detail (json), created_at. Why an ad went to the review queue, worked out on submit. Readable by admins only (since F5).
- `moderation_words`: word, created_at. Words that send an ad to review. Readable by admins, changed in the SQL Editor (since F5).
- `contact_reveals`: id, user_id, listing_id, created_at. Limits phone reveals to 20 a day per member and flags scrapers.
- `saved_listings`: user_id, listing_id, created_at. Readable only by its member, written only through `set_listing_saved` (at most 200), listed through `my_saved_listings` (since F10).
- `notifications`: id, user_id, type (request_new, request_shortlisted, request_declined, offer_received, offer_taken_back, offer_accepted, offer_turned_down, offer_expired, ad_approved, ad_rejected, ad_hidden, ad_restored; since F10 also ad_expiring, ad_expired, request_expired, caretaker_invited, caretaker_joined, caretaker_declined, caretaker_removed, caretaker_left; since F11 also viewing_booked, viewing_cancelled, viewing_reminder, viewing_slots_added; since H1 tenancy_ended; since H2 rent_received, rent_receipt_voided; since H3 maintenance_new, maintenance_updated; since 2026-12-23 ad_needs_review, for admins), request_id, listing_id, data (json: the ad's title and type, the member's name, rent, deadline, reason, side, the building for caretaker types, and the visit's start and end, whether it moved and who cancelled for visit types), read_at, created_at. Readable only by its member, live through the `supabase_realtime` publication; written only by the request and listing triggers, marked read through `mark_notifications_read` (since F9).
- `notification_emails` (F9): notification_id, status (pending, sending, sent, skipped, failed), attempts, claimed_at, sent_at, last_error, created_at. The email outbox; no member can read it.
- `notification_settings` (F9): user_id, email_enabled, updated_at. No row means emails on. Changed through `set_email_notifications`.
- `private.email_worker` (F9): the SHA-256 hash of the email worker secret, in a schema the API does not expose.
- `rent_payments` (H2): id, tenancy_id, building_id, receipt_no (1, 2, 3, ... per building, unique with building_id), kind (rent, advance), for_month (the first day of the month; empty for the advance), amount (whole taka), paid_on, method (cash, bkash, nagad, rocket, bank, other), reference, landlord_name, received_by_name, tenant_name, building_name, unit_label (written when the receipt is made), recorded_by, created_at, voided_at, voided_by, void_reason. One payment is one receipt and its counterfoil (Section 13). Readable by the tenancy's tenant and landlord side (not admins); written only by `record_rent_payment` and `void_rent_receipt`; never deleted by the app, and a tenancy with receipts cannot be deleted (clean-up deletes the receipts first).
- `private.rent_receipt_counters` (H2): building_id, last_no. Each building's last receipt number, used only by `record_rent_payment`.
- `maintenance_requests` (H3): id (made by the browser, so the photos can go into its folder first), tenancy_id, building_id, raised_by, category (plumbing, water, electrical, gas, doors_windows, walls_roof, lift_generator, pests, common_area, other), priority (normal, urgent), description (10 to 1000 characters), photo_paths (at most 3, in the private `maintenance-photos` bucket), status (open, in_progress, done, declined, withdrawn), created_at, updated_at, closed_at. Readable by the tenancy's two sides (RLS through `rent_tenancy_ids`), not by admins; a tenancy with requests cannot be deleted (on delete restrict). Written only by the H3 functions.
- `maintenance_updates` (H3): id, maintenance_id, status (in_progress, done, declined, withdrawn), note (up to 500 characters), updated_by, created_at. The story of a request, one row per answer (and the withdrawal); goes with its request.
- `viewing_slots` (F11): id, listing_id, starts_at, ends_at (at most 2 hours apart), created_by, booked_request_id (empty while free), booked_at, reminded_at, created_at. The landlord side reads its ads' times and a member the times they booked (RLS); free times reach members only through `request_viewings`. Written only by the F11 functions and the request trigger.

**Approximate pin:** when a building is added, the exact pin is rounded and moved by a random offset of up to about 250 metres. The offset is saved once, so the public pin never moves. If it changed on every page load, someone could average many loads and find the real spot.

**Database functions (called with `supabase.rpc`, each one checks the current status and the caller):** `submit_listing` (since F5 it runs the automatic checks and returns "active" or "pending_review"), `reopen_listing` (F5), `edit_live_listing`, `pause_listing`, `resume_listing`, `renew_listing`, `mark_listing_rented`, `relist_listing` and `mark_unit_vacant` (F10), `invite_caretaker`, `cancel_building_invite`, `respond_building_invite` and `remove_building_manager` (F10, with the read-only `building_team` and `my_building_invites`), `set_listing_saved` and the read-only `my_saved_listings` (F10), `add_viewing_slots`, `remove_viewing_slot`, `book_viewing` and `cancel_viewing` (F11, with the read-only `request_viewings`, `listing_viewing_slots` and `my_upcoming_viewings`, and `remind_viewings` for the scheduled job), `send_request`, `shortlist_request`, `decline_request`, `withdraw_request` (F6, with the read-only `my_requests` for the seeker and `request_inbox` for the landlord), `send_message` and `mark_thread_read` (F7, with the read-only `thread_info`, `message_threads`, `unread_message_count` and `listing_thread_counts`), `make_offer` and `accept_offer` (F8, with `expire_offers` for the scheduled job and `effective_request_status`, which every read uses so an offer past 48 hours shows as expired at once), `mark_notifications_read`, `set_email_notifications` and the read-only `unread_notification_count` (F9, with `claim_notification_emails` and `finish_notification_emails` for the email worker, which check its secret), `report_listing`, `reveal_contact`, the admin functions `moderate_listing`, `set_user_ban` and `admin_list_users` (F5, each checks `is_admin()`), the read-only `search_listings` (since F4: live ads only, public columns only, filters, sort, pages and map bounds in one call), `end_tenancy` (H1, with the read-only `managed_tenancies`, `my_tenancies` and `tenancy_info`), `record_rent_payment` and `void_rent_receipt` (H2, with the read-only `tenancy_rent_payments` and `rent_receipt_info`), and `raise_maintenance_request`, `update_maintenance_request`, `withdraw_maintenance_request` and `mark_maintenance_notifications_read` (H3, with the read-only `tenancy_maintenance_requests`, `managed_maintenance_requests`, `managed_maintenance_counts`, `maintenance_info` and `maintenance_request_updates`). A scheduled job, `private.run_scheduled_jobs()` (F10, Supabase Cron every 10 minutes; admins also through `admin_run_scheduled_jobs`), expires offers, stale requests and ads, sends the 3 day reminders and (since F11) the visit reminders, deletes old read notifications and visit times, and asks the site to send waiting emails. Admins (`is_admin()`, not banned) can read every ad, its building, address and numbers through RLS (since F5).

**Key indexes:** buildings (area_id), buildings (approx_lat, approx_lng), units (building_id, status), listings (status, monthly_rent), listings (unit_id) unique where status is active, GIN on tenant_types and building amenities, listings (published_at) where status is active, pg_trgm for spelling variants of area names (F4), rental_requests (listing_id, status) and (tenant_id, created_at), one open request per seeker per ad (unique where pending, shortlisted or offered), listings (unit_id) (F6), messages (request_id, created_at), unread messages per request and messages (sender_id, created_at) for the rate limit (F7), live offers per ad (listing_id, offer_expires_at) where offered, tenancies (unit_id, status), (listing_id), (tenant_id, created_at) and (landlord_id, created_at) (F8), notifications (user_id, created_at), unread notifications per member, (request_id) and (listing_id), waiting emails (created_at) (F9), live ads by expiry (expires_at), open requests by last change (updated_at), saved_listings (user_id, created_at) and (listing_id), waiting invitations per building and email (unique) and per email (F10), viewing_slots (listing_id, starts_at), (booked_request_id) where booked, and (starts_at) where booked and not yet reminded (F11).

**Policies that scale (F6):** the request and phone policies use "listing_id in (select managed_listing_ids())" and "user_id in (select shortlisted_member_ids())", which Postgres works out once per query. A per-row check took over a second with 20,000 requests; this takes a few milliseconds. The messages policy (F7) uses "request_id in (select my_thread_ids())" the same way, and the NID policy (F8) "request_id in (select managed_confirmed_request_ids())".

## 5. ER diagram

```mermaid
erDiagram
    DIVISION ||--o{ DISTRICT : "contains"
    DISTRICT ||--o{ THANA : "contains"
    THANA ||--o{ AREA : "contains"
    AREA ||--o{ BUILDING : "locates"
    PROFILE ||--o{ BUILDING : "owns"
    BUILDING ||--|| BUILDING_PRIVATE : "has private address"
    BUILDING ||--o{ BUILDING_MANAGER : "is managed by"
    PROFILE ||--o{ BUILDING_MANAGER : "manages as"
    BUILDING ||--o{ BUILDING_INVITE : "invites caretakers by"
    PROFILE ||--o{ BUILDING_INVITE : "sends"
    BUILDING ||--|{ UNIT : "contains"
    BUILDING ||--o{ NEARBY_PLACE : "lists nearby"
    UNIT ||--o{ LISTING : "is advertised by"
    PROFILE ||--o{ LISTING : "posts"
    LISTING ||--|| LISTING_PRIVATE : "has private contact"
    LISTING ||--|{ LISTING_PHOTO : "shows"
    PROFILE ||--|| PROFILE_PRIVATE : "has private phone"
    LISTING ||--o{ RENTAL_REQUEST : "receives"
    PROFILE ||--o{ RENTAL_REQUEST : "sends"
    RENTAL_REQUEST ||--o{ MESSAGE : "holds thread"
    PROFILE ||--o{ MESSAGE : "writes"
    RENTAL_REQUEST ||--o| TENANT_VERIFICATION : "requires on accept"
    RENTAL_REQUEST ||--o| TENANCY : "creates"
    UNIT ||--o{ TENANCY : "is rented through"
    PROFILE ||--o{ TENANCY : "rents as tenant"
    PROFILE ||--o{ REPORT : "files"
    LISTING ||--o{ REPORT : "is reported in"
    PROFILE ||--o{ SAVED_LISTING : "saves"
    LISTING ||--o{ SAVED_LISTING : "is saved as"
    PROFILE ||--o{ NOTIFICATION : "receives"
    LISTING ||--o{ VIEWING_SLOT : "offers visit times"
    RENTAL_REQUEST |o--o{ VIEWING_SLOT : "books"

    PROFILE {
        uuid id PK
        text full_name
        text preferred_locale
        int trust_level
        bool is_admin
    }
    BUILDING {
        uuid id PK
        uuid owner_id FK
        int area_id FK
        text name
        numeric approx_lat
        numeric approx_lng
        text gas
        jsonb house_rules
    }
    BUILDING_PRIVATE {
        uuid building_id PK
        text road_address
        numeric exact_lat
        numeric exact_lng
    }
    UNIT {
        uuid id PK
        uuid building_id FK
        text label
        text unit_kind
        int floor_no
        int capacity
        text status
    }
    LISTING {
        uuid id PK
        uuid unit_id FK
        uuid posted_by FK
        text listing_type
        text posted_as
        int monthly_rent
        numeric advance_months
        int open_slots
        text status
        timestamptz expires_at
    }
    RENTAL_REQUEST {
        uuid id PK
        uuid listing_id FK
        uuid tenant_id FK
        text status
        date move_in_date
        timestamptz offer_expires_at
    }
    TENANT_VERIFICATION {
        uuid request_id PK
        text nid_encrypted
        text nid_last4
        text photo_path
        timestamptz consent_at
    }
    TENANCY {
        uuid id PK
        uuid unit_id FK
        uuid request_id FK
        uuid landlord_id FK
        uuid tenant_id FK
        date start_date
        int monthly_rent
        text status
    }
    VIEWING_SLOT {
        uuid id PK
        uuid listing_id FK
        timestamptz starts_at
        timestamptz ends_at
        uuid booked_request_id FK
    }
```

## 6. Site map

```mermaid
flowchart TD
    HOME["Home: search bar, featured and latest ads"] --> SEARCH["Search results with filters and map: /ads"]
    SEARCH --> DETAIL["Ad detail: /ads/id"]
    HOME --> RIGHTS["Know your rights: /rights"]
    HOME --> LEGAL["Terms and privacy: /terms, /privacy"]
    HOME --> LOGIN["Log in and sign up"]
    DETAIL -->|"logged in"| REQ["Send request"]
    LOGIN --> DASH["Dashboard: /dashboard"]
    DASH --> PROPS["My properties: buildings and units"]
    PROPS --> POST["Post ad wizard: /post"]
    DASH --> MYADS["My ads"]
    MYADS --> POST
    MYADS --> EDIT["Edit ad"]
    MYADS --> INBOX["Requests for an ad: /dashboard/ads/id/requests"]
    MYADS --> VISITS["Visit times: /dashboard/ads/id/viewings"]
    INBOX --> VISITS
    DASH --> INBOXALL["Requests inbox: /dashboard/inbox"]
    INBOXALL --> INBOX
    DASH --> MYREQ["My requests: /dashboard/requests"]
    INBOX --> THREAD["Request thread and offer: /dashboard/requests/id"]
    MYREQ --> THREAD
    DASH --> TENANTS["Tenants: /dashboard/tenants"]
    TENANTS --> TENANCY["Tenancy: /dashboard/tenancies/id"]
    PROPS --> TENANCY
    THREAD --> TENANCY
    DASH -->|"while renting"| HOMEPAGE["My home: /dashboard/home"]
    HOMEPAGE --> TENANCY
    TENANCY --> RECEIPT["Rent receipt (print): /dashboard/receipts/id"]
    DASH --> SAVED["Saved ads"]
    DASH --> NOTI["Notifications"]
    DASH --> PROFILE["Profile and language"]
    DASH -->|"admin only"| ADMIN["Admin: /admin"]
    ADMIN --> QUEUE["Review queue"]
    ADMIN --> REPORTS["Reports"]
    ADMIN --> USERS["Users and bans"]
```

All routes sit under a language prefix: `/bn/...` (default) and `/en/...`.

## 7. Folder structure

```
house-manager/
  docs/
    PROJECT_PLAN.md
    srs/
    diagrams/
  messages/
    bn.json
    en.json
  public/
    og-bn.png, og-en.png        (F12: share pictures)
    icon-192.png, icon-512.png  (F12: web app manifest icons)
  src/
    app/
      [locale]/
        layout.tsx
        page.tsx
        listings/
          page.tsx
          [id]/
            page.tsx
        post/
          page.tsx
        login/
          page.tsx
        signup/
          page.tsx
        dashboard/
          layout.tsx
          page.tsx
          properties/
            page.tsx
            [buildingId]/
              page.tsx
          ads/
            page.tsx
            [id]/
              edit/
                page.tsx
              requests/
                page.tsx
          inbox/
            page.tsx
          messages/
            page.tsx
          requests/
            page.tsx
            [id]/
              page.tsx
          saved/
            page.tsx
          notifications/
            page.tsx
          profile/
            page.tsx
        admin/
          layout.tsx
          page.tsx
          queue/
            page.tsx
          reports/
            page.tsx
          users/
            page.tsx
        rights/
          page.tsx
        privacy/
          page.tsx
        terms/
          page.tsx
      auth/
        callback/
          route.ts
      sitemap.ts
      robots.ts
    components/
      ui/
      layout/
      listings/
      properties/
      wizard/
      requests/
      admin/
    lib/
      supabase/
        client.ts
        server.ts
        middleware.ts
      validation/
        listing.ts
        request.ts
      crypto/
        nid.ts
      geo/
        approx-pin.ts
      images/
        compress.ts
      utils.ts
    i18n/
      routing.ts
      request.ts
    middleware.ts
  supabase/
    config.toml
    migrations/
    seed.sql
  e2e/                        (F12: Playwright, public-pages and request-to-tenancy specs)
  playwright.config.ts
  .env.example
  .github/
    workflows/
      keep-alive.yml            (F12)
  package.json
  README.md
```

## 8. Build tools
- Editor: VS Code (Windows), with ESLint, Prettier, Tailwind CSS IntelliSense, and the Supabase extension
- Test browser: Chrome (plus Chrome device mode at 360px for mobile)
- Runtime: Node.js LTS
- Package manager: npm (simplest for a five-person team on Windows)
- Framework CLI: `npx create-next-app@latest`, `npx shadcn@latest`
- Database: Supabase CLI for migrations (`supabase db push`) against a cloud dev project, so nobody needs Docker
- Validation: zod schemas shared by the form and the server action
- Tests: Playwright with axe (F12, `e2e/`): the public pages in both languages and the request-to-tenancy flow. Each feature's database rules are checked on a local Postgres before its pull request, so no separate unit test suite was added
- Deploy: Vercel connected to GitHub, auto-deploy on `main`, preview on every pull request
- Version control: Git and GitHub, one branch per feature, pull request with at least one teammate review, synced to the Claude Project

## 9. Feature roadmap

Each feature is small enough to build, test and deploy on its own.

- [x] **F1: Foundation.** Next.js app with Tailwind, shadcn/ui and next-intl (bn and en). Header with language toggle, footer. Supabase connected. Sign up with email and password, Google sign-in, log out. Profile page (name, photo, phone, language). Sign-up question that sets the default mode, and mode-based menus with a switch. Free SMTP connected. Deployed to Vercel.
  Done when: a teammate opens the live link on a phone, switches to English, signs up with Google, and edits their profile.
- [x] **F2: Properties and posting an ad (text).** Location tables seeded (Bangladesh divisions and districts, Mirpur thanas and areas). Wizard: (1) pick a building or add one (name, location, pin, gas, facilities, house rules, nearby places), (2) pick a unit or add one, (3) ad type and who is posting, (4) costs with the advance warning, (5) tenant types and extra rules, (6) review. Save as draft, submit. A simple "My properties" page lists buildings and units with their status.
  Done when: a member adds one building with two units, posts a flat ad for one unit, starts a second ad without retyping the address, and sees the advance warning above one month.
- [x] **F3: Photos and ad page.** Upload 4 to 8 photos with browser compression, reorder, choose cover. Public ad detail page with gallery, approximate pin, costs table, rules. Exact address and phone reveal only for logged-in members. Basic SEO metadata and a share preview.
  Done when: a logged-out visitor sees the ad without the address, and logs in to see it.
- [x] **F4: Browse, search, map.** Home page, search by area or keyword, filters (rent range, type, tenant type, bedrooms, amenities, gas, available from), sort (newest, rent low to high), map view with markers inside the visible area, pagination.
  Done when: filtering "Mirpur 10, bachelor_male, gas line, under 15,000" shows only matching ads, both as a list and on the map.
- [x] **F5: Moderation.** Auto-checks on submit, trust levels, first ad to review queue, report button, auto-hide at 3 reports, admin pages (queue, reports, users).
  Depends on F2 and F3.
  Done when: a new member's first ad waits in the queue, an admin approves it, and the member's second ad goes live directly.
- [x] **F6: Rental requests.** Send request form, "My requests", requests inbox per ad, shortlist, decline with reason, withdraw. Phone shared on shortlist. Request limits.
  Depends on F3.
  Done when: a member sends a request, the landlord shortlists it and sees the member's phone number, declines another with a reason the member sees, and the member withdraws a request, after which the landlord no longer sees the number.
- [x] **F7: Message thread.** One thread per request, live updates with Supabase Realtime, unread counts.
  Depends on F6.
  Done when: a seeker and a landlord write to each other on one request, each sees the other's message appear without reloading, the unread number goes up in the other person's menu and back to zero when they open the thread, and the thread becomes read-only after the request is declined.
- [x] **F8: Offer and confirm.** Make offer (48 hours), accept with NID number, photo, permanent address and consent, NID encrypted on the server, tenancy created in one transaction, other requests auto-declined when full.
  Depends on F6.
  Done when: with two seekers on one flat, accepting the offer creates one tenancy, marks the ad rented, and declines the other seeker automatically.
- [x] **F9: Notifications.** In-app bell plus email for new request, shortlisted, offer, confirmed, declined, ad approved or rejected (section 1.10).
  Depends on F5 to F8.
  Done when: a member sends a request and the landlord's bell shows it at once, the landlord shortlists it and makes an offer, and the member gets both in the app (live) and by email in their own language, with links to the request; opening a notification marks it read, and a member who turns emails off still sees notifications in the app but gets no more emails.
- [x] **F10: Managing ads and properties.** Edit, pause, renew, 30-day expiry with reminder, mark as rented manually, re-list a vacant unit with details and photos pre-filled, add a caretaker to a building, saved ads.
  Depends on F5 to F9.
  Done when: a poster edits, pauses and renews a live ad, marks it rented and re-lists the place with its details and photos filled in; an ad past 30 days expires with a reminder first; an owner adds a caretaker who can then answer the building's requests; and a member saves an ad and finds it under Saved ads.
- [x] **F11: Viewing slots.** Landlord adds time slots, a shortlisted seeker books one, moves or cancels it; reminders 3 hours before; a closed request frees its time.
  Depends on F6 to F10.
  Done when: the landlord adds times, a shortlisted member books one and moves it, another member cannot take a booked time, both sides see the visit and get the reminder, and a closed request frees its time.
- [x] **F12: Polish.** Sitemap, structured data, Lighthouse pass, accessibility check, keep-alive workflow, Playwright tests for the request-to-tenancy flow.
  Done when: the sitemap lists the live ads and the public pages, ads have structured data and share previews, Lighthouse shows 100 for accessibility and SEO on the live public pages, axe finds no serious problems, the keep-alive workflow runs, and the Playwright test goes from a new ad to a tenancy.
  As built in F12 (no database change): `robots.txt` (previews closed) and `sitemap.xml` (made at most once an hour through `search_listings`, so it lists only what visitors can open: home, search, the area, thana and ad type pages that have live ads, every live ad with its cover photo, rights, terms and privacy, each in both languages with hreflang links). JSON-LD: `RealEstateListing` with `Apartment` or `Room` (rooms, size, floor, the area and district only, the rent per month in BDT) and `BreadcrumbList` on live ad pages, breadcrumbs on area and thana pages, `WebSite` and `Organization` on the home page. Every indexable page sets its own canonical link and hreflang links (with `x-default` to Bangla); the layout no longer sets a canonical. Site icons, a web app manifest, and a share picture per language (`public/og-bn.png`, `og-en.png`) for pages without a photo. The pages **Know your rights** (`/rights`, the 1991 Act in plain words, with a link to the official text), **Terms of use** and **Privacy policy** in both languages, linked from the footer and the sign-up form. Speed: zod and the Supabase client no longer load on visitors' pages (zod-free `validation/options.ts` and search parsing, the request form loaded on its own, the bell loading its live connection after the page), the Bangla font preloaded through `next/font/local` (same file, no layout shift), and an early connection to Supabase Storage. Accessibility: a skip link, one h1 on every page, the language button and the account menu named by what they show, underlined links in text, a results heading on search, and the message list inside a log region. Tests: `e2e/public-pages.spec.ts` (24 tests, axe on every public page in both languages) and `e2e/request-to-tenancy.spec.ts` (building, unit, ad with photos, approval if needed, request, shortlist, message, visit, offer, acceptance, tenancy), run with `npm run test:e2e` against a running site (SETUP.md 8.11).

House Manage (Part 2, section 1.11):
- [x] **H1: Tenancy pages.** (Merged 2026-12-04, PR #19.) Tenants for the landlord side, the tenancy page for both sides, My home for the tenant, links from My properties and the request page, ending a tenancy (end date and reason; the unit becomes vacant and can be re-listed; the tenant is told).
  Depends on F8 to F10.
  Done when: the landlord sees the tenant on Tenants, both open the tenancy page and see the details for their side, the tenant sees My home, the landlord ends the tenancy, the tenant is told, and the unit can be re-listed.
- [x] **H2: Rent ledger and Section 13 receipts.** (Merged 2026-12-05, PR #20.) A ledger per tenancy (one row per month from the start date, the advance), payments recorded by the landlord side, each one a receipt numbered per building with a print-ready page in Bangla or English, voiding instead of editing, the tenant told about each receipt.
  Depends on H1.
  Done when: the landlord records a month's rent and the advance, opens and prints the receipt, voids a wrong one and records it again; the tenant sees the ledger and the receipts on My home and is told about each one; nobody else can open them.
- [ ] **H3: Maintenance requests.** (Started 2026-12-06, with the iPhone Chrome print fix.) The tenant reports a problem (category, urgent or normal, description, up to 3 photos in a private bucket); the landlord side answers it (in progress, updates, done or declined, with a note); both sides are told; a list per building for the landlord side; the tenant withdraws a request nobody has answered.
  Depends on H1.
  Done when: the tenant reports problems with and without photos, the landlord side sees them by building and answers each step, both are told, the tenant withdraws one, nobody else can open them; on an iPhone the receipt prints from Chrome (through the note) and from Safari.
- H4 monthly bills and dues, H5 DMP form and agreement, H6 notice board and emergency alerts follow (section 1.11).

**Later, for production (not part of the course):** phone OTP, featured ads paid with bKash, NID verified badge, housing society accounts, moderation team tools, tile provider for maps, Flutter app on the same Supabase backend, commercial and garage ads.

## 10. Decisions log
| Date | Decision | Reason | Alternatives rejected |
|---|---|---|---|
| 2026-10-03 | Next.js (App Router) | Server-rendered ad pages for Google and Facebook previews, dashboard in the same codebase, large ecosystem | React SPA (no SEO), Astro (content-first), SvelteKit (learning cost) |
| 2026-10-03 | Supabase | Postgres, auth, storage and realtime in one free service. RLS enforces privacy in the database. Flutter SDK for the future app | Firebase (weak multi-filter queries, NoSQL), Laravel or Django (server to host, more code), Express with MongoDB (hand-built auth and uploads) |
| 2026-10-03 | Vercel Hobby | Best Next.js hosting, PR previews for team review | Render (cold starts), Netlify (fine, weaker Next.js support) |
| 2026-10-03 | Leaflet with OpenStreetMap, no geocoding | Free, no billing account | Google Maps (needs billing) |
| 2026-10-03 | One account per person, with a seek or host mode switch | A tenant can sublet, a landlord can rent elsewhere, tenants later become owners, and one phone per account blocks brokers. The mode switch keeps menus simple | Separate landlord and tenant accounts (sublets need landlord features anyway, duplicate profiles and NID records) |
| 2026-10-03 | Residential ads first, including sublet and mess seat | Most common in Mirpur | Commercial and garage now |
| 2026-10-03 | Owners, caretakers and subletting tenants can post, brokers cannot | "No broker" is the main promise | Open posting |
| 2026-10-03 | Exact address and phone only after login, pin offset for visitors | Reduces scraping and protects owners | Fully public details |
| 2026-10-03 | Staged disclosure, NID only after an accepted offer | Stops fake ads harvesting NIDs, follows PDPA 2026 minimum collection | NID with every request |
| 2026-10-03 | Two-sided confirmation (offer, then accept) | Neither side can create a tenancy alone | Landlord-only confirm |
| 2026-10-03 | Layered moderation | Scales without reviewing every ad | Manual review of all ads |
| 2026-10-03 | Free tier only, monetization later with no commission | Course budget. Commission model failed for Bproperty | Commission per rental |
| 2026-10-03 | Ads attach to units inside buildings, entered once per landlord | Landlords with several properties, one-click re-listing, building-level house rules, and a building community in House Manage all need one shared building record | Each ad carrying its own full address and property details |
| 2026-10-03 | Caretakers are building managers added by the owner | The same role can post ads now and manage tenants later | A posted_as flag only |
| 2026-10-05 | Vercel Functions run in Singapore (sin1), set in vercel.json | The database is in Singapore. Vercel's default (Washington) added about a second to every page | Default region |
| 2026-10-05 | Pages check the login with getClaims and run lookups in parallel | getClaims checks the token locally, getUser asks the Auth server every time | getUser on every page |
| 2026-10-05 | The building form has four short parts (basics, address and pin, facilities and rules, nearby places) | Keeps each part at about six fields (U1 usability rule) | One long form |
| 2026-10-05 | Who is posting comes from the person's link to the building (owner, caretaker, or the tenant who added it) | The same person cannot claim different roles on different ads for one building | Free choice per ad |
| 2026-10-05 | One open ad per unit, drafts included | Stops two managers drafting the same unit, and keeps "one active ad per unit" simple | Several drafts per unit |
| 2026-10-05 | In F2, Publish makes an ad live straight away | Photos (F3) and moderation (F5) are not built yet. F3 added the 4 photo minimum, F5 adds the review queue | Waiting for review from F2 |
| 2026-10-05 | Added gas_bill to listings | Who pays for gas is one of the first questions in Dhaka ads | Leaving it to other_charges |
| 2026-10-06 | Photos are a wizard step of their own (step 6), and the cover is always the first photo | One clear place for photos, and "make cover" is the same as moving a photo to the front | Photos inside step 3, a separate cover flag |
| 2026-10-06 | Photo files go to `<user id>/<listing id>/` and rows are added by a database function that checks the file exists, the draft, the 8 photo limit and duplicates | A browser cannot attach someone else's file or go past the limit | Inserting rows straight from the browser |
| 2026-10-06 | Photos can be changed only while the ad is a draft | Editing live ads belongs to F10 (edit, pause, renew) | Editing live ads now |
| 2026-10-06 | Phone numbers through `reveal_contact`, 20 different ads per member per 24 hours; the same ad again is free | Plan FR12. In F2 any member could read every number directly, which made scraping easy | Reading `listing_private` directly |
| 2026-10-06 | Visitors cannot read the building name (column grant) | The name is often the name on the gate or the house and road number, which would defeat the approximate pin | Showing the name to everyone |
| 2026-10-06 | Visitors see a 300 metre circle instead of a pin | A pin looks exact even when it is moved; the circle shows that the spot is approximate | Showing the offset pin |
| 2026-10-06 | Publishing opens the ad's own page with a "your ad is live" note | The landlord sees what tenants see and can share the link right away | Back to My ads |
| 2026-10-09 | Search is one read-only database function, `search_listings`, that returns only live ads and only columns visitors may see | Every filter, the keyword, sort, page and map bounds in one round trip, and privacy is fixed in one place | Several PostgREST queries joined in the app, a public view |
| 2026-10-09 | Search page at `/ads` (ad pages stay at `/ads/id`), every filter in the URL | Shareable and bookmarkable searches, Google can index area pages, and the forms work without JavaScript | `/listings`, filters kept only in page state |
| 2026-10-09 | Keyword search never looks at the building name or address | Visitors cannot read those (F3), so a search must not reveal them either | Searching every text column |
| 2026-10-09 | `listings.search_text` stores the title and description in compact form | Working it out on every search made a three word search take seconds with 5,000 long ads | Normalising text in each query, a trigram index |
| 2026-10-09 | Typing an exact area name ("Mirpur 10", "মিরপুর ১০") as the keyword switches to the area filter | "10" alone would also match Mirpur 1, 11 and 12 | Plain keyword matching |
| 2026-10-09 | Map markers sit on the public (approximate) pin, one per building with the cheapest rent, with a note and a zoom limit | Same information as the ad page's circle, and ads in one building share one pin | A circle per ad, exact pins |
| 2026-10-09 | The map loads up to 300 matching ads first, then asks for the ads inside the visible area after each pan or zoom | Plan F4 ("markers inside the visible area"), and the first view needs no extra request | Loading every ad at once, a "search this area" button |
| 2026-10-09 | Filters apply with a button (sidebar on computers, bottom sheet on phones); sort applies at once | A phone does not reload after every tap | Applying every change at once |
| 2026-10-15 | Every automatic check except missing fields is a flag that sends the ad to review; flags are stored in `listing_flags`, readable by admins only | The poster cannot tell which check stopped the ad, so a broker cannot tune the text around it; admins see the reason | Refusing flagged ads outright, flags on the listings row (visible to everyone for live ads) |
| 2026-10-15 | The phone check counts buildings (4 or more), not ads | An owner with many flats in one building is normal; a broker spreads one number across many buildings | 4 or more ads |
| 2026-10-15 | A mobile number written in the ad text is a flag | It gets around the 20 a day reveal limit | No check |
| 2026-10-15 | Banned words live in a table, matched in compact form | The team changes the list without a migration; "no broker" ads land in the queue, so the description hint says it is not needed | Words in code |
| 2026-10-15 | Rent check: median of 5 or more live ads of the same type in the area, then the thana, else fixed bounds | Works from the first ad and becomes sharper as ads come in | Fixed bounds only |
| 2026-10-15 | Photos must have a shorter side of at least 600px unless they were large enough to be shrunk to 1,600px; checked in the browser before upload and again in `add_listing_photo` | Smaller photos look blurry on the ad page and cards; panoramas stay allowed | Flagging small photos for review |
| 2026-10-15 | Taking an ad down (reject) upholds its open reports and sets the poster to level 0; keeping it (restore) dismisses them | One decision per ad, and the trust rule "no upheld reports" follows from it | Separate report and ad decisions |
| 2026-10-15 | The poster can take a waiting or rejected ad back to a draft; a rejected ad sent in again always goes to review | Fixing an ad is quicker than posting it again, and a fix is checked once more | New ad after every rejection |
| 2026-10-15 | A ban hides live ads and rejects waiting ads; an unban leaves them hidden | A wrong ban is easy to undo ad by ad, and a waiting ad never skips review | Deleting the member's ads |
| 2026-10-15 | Admin pages answer "page not found" to non-admins, and admins are set only in the SQL Editor | The pages do not reveal themselves, and nobody can make themselves an admin from the app | An admin role picker in the app |
| 2026-10-15 | Admins cannot approve or restore their own ads | A second admin looks at it | Self-approval |
| 2026-10-30 | A request needs a name and a mobile number on the profile | The landlord sees the name at once and calls the number after shortlisting; a shortlist without a number is useless | Asking for the number only at shortlisting |
| 2026-10-30 | Household type is family, bachelor (male) or bachelor (female); occupation is free text | Matches how Dhaka ads describe tenants; student or job holder is an occupation, not a household | Reusing the five ad tenant types |
| 2026-10-30 | People are limited to the ad's maximum, and to the seats on offer for a mess | The landlord already said so in the ad, and the form tells the member before sending | Allowing any number and leaving it to the landlord |
| 2026-10-30 | Besides 10 open requests, at most 20 requests in 24 hours, and no new request after a decline on the same ad | Withdrawing and sending again would otherwise flood a landlord; a "no" should stay a no | Only the 10 open limit |
| 2026-10-30 | Decline reasons are fixed choices (plus a note), stored as a code | The member reads the reason in their own language; F8's automatic decline uses the same "no longer available" code | Free text only |
| 2026-10-30 | The poster and the building's managers answer requests; admins read them but cannot answer | Owners and caretakers act for the building; an admin acting as a landlord would share a member's phone with the wrong person | Poster only; admins acting on requests |
| 2026-10-30 | Shortlisting only while the ad is live and the member is not banned; declining and withdrawing always allowed, even when banned | A hidden ad may belong to a broker, so no phone numbers go to it; closing a request shares nothing | Blocking every action on hidden ads or for banned members |
| 2026-10-30 | My requests and the inbox come from two read-only database functions | A member's request must still show its ad's title after the ad is hidden or rented, without opening hidden ads to everyone who asked | Widening the listings policy for requesters |
| 2026-10-30 | Landlords see the number of new requests in the menu and on the dashboard | Notifications only come in F9 | Nothing until F9 |
| 2026-10-31 | One thread per request, on the request's own page, for both sides | The request is what the two people talk about, and F8's offer belongs on the same page | A separate chat per pair of members |
| 2026-10-31 | The landlord side is one side: the poster and the building's managers read and write the same thread, and a read by any of them counts as read | Owners and caretakers share the work on a building (as in F6); the seeker sees who wrote | Separate threads per manager |
| 2026-10-31 | Admins cannot read messages | The plan promises messages only to the two sides; a report-a-message feature can share one message with admins later | Admin access like requests |
| 2026-10-31 | Open while new, shortlisted, offered or confirmed; read-only after decline, withdraw or expiry; paused while the ad is hidden or rejected | The two sides need to talk until move-in; a closed request or a possible scam ad should not keep collecting messages | Messages only after shortlisting |
| 2026-10-31 | Before the landlord side answers, the seeker can add 3 messages; 30 messages per member in 10 minutes | A new request should not turn into a stream of reminders, and scripts cannot flood anyone | No limits |
| 2026-10-31 | Live updates with Realtime Postgres Changes on the messages table, checked against its read policy; pages also catch up on focus and every 15 seconds while offline | Simplest setup on the free plan, reuses the RLS policy, and keeps working when the connection drops | Broadcast with private channels per member (Supabase's advice for thousands of listeners at once; the upgrade path if the site grows) |
| 2026-10-31 | A Messages page and a live unread number in the menu, in both modes | A landlord who also looks for a place sees every conversation in one list; notifications only come in F9 | Unread numbers only on request pages |
| 2026-11-01 | An offer carries its own terms (rent, advance, move-in date, note), copied to the tenancy on accept | The two sides may agree a rent different from the ad after talking; the tenancy records what was agreed | Taking the ad's rent as it is |
| 2026-11-01 | A request takes one place, or one seat per person on a mess; open offers never hold more places than are left | A group of two in a mess takes two seats, and two offers can never promise the same seat | One place per request (section 1.4's "goes down by one") |
| 2026-11-01 | The NID number is encrypted in the Next.js server (AES-256-GCM, key only on Vercel, bound to the request and the member); the database gets the ciphertext and the last 4 digits | A copy of the database alone reveals no number, and a value copied to another row cannot be read | pgcrypto or Supabase Vault (the key would live next to the data) |
| 2026-11-01 | The full NID number appears only on **Show**, for the tenant and the landlord side, decrypted on the server each time | The DMP form needs the full number, but a page left open should not display it | Showing it in full on the page |
| 2026-11-01 | The tenant's photo is uploaded from the browser to the private bucket before accepting; `accept_offer` checks it is the member's own upload for this request, and the server removes it again if accepting fails | Vercel limits server request bodies, and the database never trusts a path from the browser | Uploading through the server action |
| 2026-11-01 | Admins cannot see NID details or the tenant photo; they still see requests and tenancies | Section 1.5 promises them only to the landlord | Admin access like requests |
| 2026-11-01 | Offer expiry is worked out on every read and written the next time the ad is touched; F10's job calls `expire_offers()` for all ads | Correct to the minute without a scheduled job on the free plan | A job every few minutes now |
| 2026-11-01 | After an offer expires the member can ask again; after a decline (a taken back offer included) they cannot | An unanswered offer is not a "no" from the landlord | Treating expiry like a decline |
| 2026-11-01 | No accepting while the ad is hidden or rejected; turning the offer down still works | A hidden ad may be a scam, so no NID goes to it | Allowing it |
| 2026-11-01 | The automatic decline uses the "no longer available" reason, with no separate message | Each member reads it in their own language, and the thread already shows the step | A system message in every thread |
| 2026-11-01 | Only a rented ad can have 0 places (database check) | Drafts are edited directly, so the check keeps a draft from being set to 0 | No lower bound |
| 2026-11-01 | `rental_requests` joins the Realtime publication; the request page, the lists and the dashboards refresh on changes | An offer or an acceptance shows on the other side's open page at once, through the same read policy | Polling only |
| 2026-11-02 | Notifications are written by triggers on `rental_requests` and `listings`, in the same transaction as the change | Every path that changes a request or an ad (the request functions, `accept_offer`'s automatic declines, `expire_offers`, moderation, three reports) notifies without each function having to remember it | A call in every database function, notifications written by the app server |
| 2026-11-02 | A notification stores a type and the values its text needs; the sentence comes from `messages/*.json` | The member reads it in their own language, and changing a sentence needs no migration | Storing finished sentences in one language |
| 2026-11-02 | Notification types are text with a check, not an enum | Later features (F10's expiry reminders, F11's viewing slots) add types with one constraint change | A Postgres enum |
| 2026-11-02 | Emails go from an outbox through the Next.js server (nodemailer, the project Gmail's SMTP), right after the action (`after`); the server claims emails with its own worker secret, whose hash is in the database | No Supabase secret key in the app (a leaked worker secret can only send waiting notification emails), the same Gmail as the auth emails, and the member never waits for SMTP | The Supabase secret key on Vercel; a Supabase Edge Function with a database webhook (more parts for the team to deploy); Resend or Brevo (need a domain) |
| 2026-11-02 | No email older than 24 hours is sent; a failed email is tried 3 times | A late "you have an offer" is misleading, and a wrong password must not resend old news once fixed | Sending everything whenever the setup is ready |
| 2026-11-02 | Emails say what happened and link to the page, without addresses, phone numbers, NID or free text | Email is less private than the app, and free text written in one language would mix languages | Full details in the email |
| 2026-11-02 | One email switch per member (on by default), on the Notifications page and linked from every email | Simple, and a member can always stop emails | A switch per type (later, if members ask) |
| 2026-11-02 | The bell lives in the header and opens a Notifications page; no dropdown and no menu item | Visible on every page in both modes, and a page works the same on phones and computers | A dropdown list, a dashboard menu item |
| 2026-11-02 | Opening a request's page marks its notifications read | The member has seen the news there, whichever way they came | Only marking read from the bell |
| 2026-11-02 | Expiry is told to both sides, whoever's action wrote it | Nobody chose it, and the landlord needs to offer the place to someone else | Treating it like the writer's own action |
| 2026-11-02 | New messages do not create notifications | Messages already have a live unread number (F7), and an email per message would be noise | A notification per message |
| 2026-11-22 | The scheduled job runs in the database with Supabase Cron (`pg_cron`) every 10 minutes, and calls the site through `pg_net` only when emails are waiting | Free, exact to the minute, and every timed rule lives in one SQL function; Vercel Hobby cron runs at most once a day | Vercel cron (daily), a GitHub Actions schedule (needs a workflow token and often runs late), an outside cron service |
| 2026-11-22 | The site's email route checks a separate cron secret, kept in Supabase Vault and on Vercel | A leaked cron secret can only ask the site to send emails already waiting; the worker secret stays only on Vercel | No secret on the route; the worker secret in the database |
| 2026-11-22 | Pause is a flag on a live ad (`paused_at`), not a new status | The F5 to F9 rules for live ads (shortlist, offer, accept, messages, admin actions) keep working unchanged, and a new enum value cannot be used in the same SQL Editor run that adds it | A `paused` status |
| 2026-11-22 | A paused ad keeps its page and its open requests; only new requests, search and phone reveals for new people stop | The landlord pauses to stop new contacts while talking to the people already waiting | Treating a pause like a hidden ad |
| 2026-11-22 | Live ads are edited in place through one function, and the automatic checks run again only for what changed; a flag an admin already approved on the ad does not send it back | Small fixes stay live, a new broker word or number still goes to review, and a rent check that drifts with the market does not punish a text edit | Taking the ad offline for every edit; no checks on edits |
| 2026-11-22 | Renew in the last 7 days, or up to 30 days after expiry, for 30 days from now, without changing "Posted on" | Ads stay current without endless bumping; a renewed ad keeps its link and requests | Renew any time, renewing as a new post |
| 2026-11-22 | Mark as rented declines open requests with "filled" and makes no tenancy | The tenant is not on the site; members waiting should know at once, as in F8 | Leaving requests open |
| 2026-11-22 | Re-list makes a new draft (through the checks again) and the server copies the photos | A rented or long-expired ad may be out of date; storage files cannot be copied in SQL | Reactivating the old ad |
| 2026-11-22 | Caretakers are invited by email and must accept; the owner never learns whether an email has an account | The caretaker sees seekers' and tenants' details, so both sides agree, and the form cannot be used to find members | Adding by email at once; searching members by name |
| 2026-11-22 | A removed or leaving caretaker's ads in the building, their tenancies and the ads' contact number pass to the owner | The caretaker must not keep reaching tenants' NID details or seekers' phones through ads they posted | Leaving the ads with the caretaker |
| 2026-11-22 | Only the poster edits, pauses, renews and marks an ad rented | Matches drafts, submitting and reopening (F2, F5); the building's other managers still answer requests | Every building manager |
| 2026-11-22 | Saved ads show full details only while live or paused; a rented ad keeps its title and area; anything else only "no longer available" | A hidden or rejected ad may be a scam and should not stay visible through a saved list | Showing the saved ad as it was |
| 2026-11-26 | Visit times belong to the ad, one visit per time, added as a day, from, until and a visit length | One ad is one place to show; cutting a free afternoon into visits is one step for the landlord, and one family at a time keeps visits private | Times per building; open house times for many members; free-form proposals in messages only |
| 2026-11-26 | Members book only while shortlisted or holding an offer | The landlord chose to share their phone with these members (F6), so the exact address and a meeting are the next step; a fake ad cannot collect visits from everyone who asked | Booking right after sending a request |
| 2026-11-26 | One coming visit per request; booking another time moves it; at most 5 bookings a day | A member needs one visit, and moving back and forth would flood the landlord with notices | Several visits at once; no limit |
| 2026-11-26 | Booking closes 1 hour before a visit; times are added only from 1 hour ahead, between 7 am and 10 pm, up to 14 days ahead | The landlord side sees the booking in time, visits stay in daylight and evening hours, and a visit fits inside the ad's 30 days | Booking up to the start; any hour |
| 2026-11-26 | A closed request frees its coming visit; a confirmed tenant keeps theirs | A declined or withdrawn member should not still turn up, and the time can go to someone else; a tenant may still want to see the place before moving in | Keeping visits until someone cancels them |
| 2026-11-26 | Members are told about new times once until they open the notice, without a count | A landlord adding times day by day would otherwise send a notice every time | A notice per added batch |
| 2026-11-26 | A reminder to both sides 3 hours before, from the scheduled job, none for late bookings | People forget visits; the job already runs every 10 minutes (F10); a booking made shortly before is its own news | No reminder; a reminder the day before (visits are at most 14 days ahead and often the next day) |
| 2026-11-26 | A coming or recent visit keeps a request from closing as stale | A visit is a step on the request even when nobody writes | Only messages and status changes count |
| 2026-11-26 | Visit times are not in the Realtime publication; booking and cancelling touch the request's `updated_at` instead | Open request pages and the landlord's page already refresh on request changes (F8), so no new channel is needed on the free plan | Adding viewing_slots to Realtime |
| 2026-11-26 | An email of a type the deployment does not know is left for a newer deployment (marked failed, tried again later) | Production and previews share the dev database, so an older deployment can claim emails a new feature created | Sending them with a fallback text |

| 2026-11-26 | F12 adds no migration; the sitemap reads ads through `search_listings` | It already returns only live, unpaused ads with visitor columns, so the sitemap cannot list anything a visitor cannot open, and testing needs no SQL step | A new `sitemap_listings()` function |
| 2026-11-26 | Structured data uses `RealEstateListing` with the area only, and breadcrumbs | Google has no rich result for rentals, but breadcrumbs show in results and the listing data helps other search engines and AI tools; the street address stays private (section 1.5) | `Product` or `Offer` alone; including the exact address or pin |
| 2026-11-26 | Previews are closed in robots.txt; canonical links always point to the live site | Previews share the dev database and show test data | Letting previews be indexed |
| 2026-11-26 | Know your rights, Terms and Privacy are written in plain language from the Blueprint and the Act, with a "not legal advice" note on the rights page | The SRS asks for them, and members need to know what is shared and when | Copying a generic template |
| 2026-11-26 | Public pages load no zod and no Supabase client; the Bangla font is preloaded with `next/font/local` | About 155 KB less JavaScript on phones, and the text no longer jumps when the font arrives (layout shift 0.27 to 0 on the home page) | Leaving the bundles as they were; `font-display: optional` (first visits would show a system font) |
| 2026-11-26 | End-to-end tests run on a laptop against a running site, not in GitHub Actions | They write data as test accounts on the shared dev database and need their passwords | A CI job on every pull request |
| 2026-11-26 | The keep-alive workflow opens the live search page and reads one public row with the publishable key, twice a week | It works without any secret for the dev project (through the site) and covers the demo project once its two secrets are set | pg_cron only (it stops when the project pauses); an outside ping service |
| 2026-12-04 | H1: only the landlord side ends a tenancy; the tenant gives notice in the request's thread | The landlord side decides when a unit is free to re-list, and an end the tenant records alone could free a unit the landlord still counts as rented | A tenant "end" button; a separate notice step with its own notification (later, if landlords ask) |
| 2026-12-04 | H1: the end date runs from the confirmation day (or the move-in date, if earlier) up to today; no future end dates | A future date would need the scheduled job to end tenancies later, and the unit would look free before it is | Ending on a future date |
| 2026-12-04 | H1: the end reason is a fixed code plus an optional note; the note is shown to the tenant on the page but never copied into the notification or email | The same as decline reasons (F6) and notifications (F9): every member reads the reason in their language, and emails carry no free text | Free text only |
| 2026-12-04 | H1: ending keeps the NID details; the tenancy page shows the address and phone numbers to both sides after the end too | The landlord side needs the record (DMP form, settling the advance), and the tenant needs the landlord's number to get the advance back | Deleting the NID details on ending (planned only for cancelling before move-in) |
| 2026-12-04 | H1: a mess room's beds go back to its live ad when a tenant leaves, and a rented mess ad can be re-listed for the free beds while others stay | A mess fills and empties seat by seat; waiting until every tenant has left would keep free beds off the site | Re-listing a mess only when it is empty |
| 2026-12-04 | H1: the tenancy page is not for admins | It shows both sides' phone numbers and the exact address; admins still read tenancies through the table (F8) for support | Opening it to admins like requests |
| 2026-12-04 | H2: receipts are numbered per building (1, 2, 3, ...), one book shared by everyone who manages the building | A printed receipt book belongs to the building; the owner and the caretaker write in the same book, and a tenant sees one series | Numbers per landlord, or per tenancy |
| 2026-12-04 | H2: a month's rent counts as overdue after the 15th of the next month; no agreed due day yet | The Act's rule when no other day was agreed (Section 18), and the tenancy has no due-day field; H4 adds an agreed day with the due reminder | A due day per tenancy now |
| 2026-12-04 | H2: one payment is one receipt for one month (or the advance), never more than what is still due | A receipt says what it is for; two months paid together become two receipts, and the ledger can never show a negative balance | One receipt over several months; overpayments carried forward |
| 2026-12-04 | H2: every month from the move-in date's month counts a full month's rent | Rent in Dhaka is paid by the calendar month; a part first month or a waived month needs adjustments, which belong with H4's bills | Working out a part first month |
| 2026-12-04 | H2: receipts are never edited or deleted; a wrong one is voided with a reason, keeps its number and is told to the tenant (`rent_receipt_voided`) | Section 13 asks for a counterfoil; a silent change would let a landlord rewrite what the tenant was given | Editing receipts; voiding without telling the tenant |
| 2026-12-04 | H2: the names, building and unit are written onto the receipt when it is made; for a caretaker's ad the landlord named is the owner from the ad | A receipt must say the same thing later; the caretaker receives on behalf of the owner | Reading the current names on every view |
| 2026-12-04 | H2: only the landlord side records payments, and receipts are not for admins | The receipt is the landlord's statement that money was received; the tenant's own "I paid" claim with a transaction ID is future work | A tenant "I paid" button now |
| 2026-12-04 | H2: printing is the browser's print window on the receipt page (save as PDF there) | Works on every phone and computer without a PDF library or server work, and shapes Bangla correctly | Server-made PDF downloads (future work) |
| 2026-12-05 | H2: My home stays in the menu after a tenancy ends (any tenancy as tenant, not only an active one) | Found in team testing: after the end a former tenant had no way from the menu to the ended tenancy and its Section 13 receipts | Showing it only with an active tenancy (H1) |
| 2026-12-06 | H3 starts early (on 2026-12-06 instead of 2026-12-12), in one pull request with the iPhone Chrome print fix; merged before the pre-defense if team testing passes by the evening of 2026-12-08, otherwise on 2026-12-12 | Sifat's decision | Waiting until after the pre-defense |
| 2026-12-06 | H3: only the tenant of an active tenancy reports problems; the landlord side (poster and building managers) answers; admins do not see requests | The same two sides as the tenancy page and receipts; requests show the unit, photos and the tenant's number | Letting caretakers report for a unit, or admins read requests |
| 2026-12-06 | H3: statuses open, in progress, done, declined, and withdrawn by the tenant while open; an answer can carry a note (needed to decline and for a progress update); every answer is kept | The tenant sees why and when; a progress note covers "the plumber comes Saturday" without a new status | Free editing of a status or a note; a reopen step (a new report instead) |
| 2026-12-06 | H3: photos are uploaded before the request is saved, into a private bucket folder named after the request's id, which the browser makes; the database checks each photo is there | The request and its photos are saved together, and a retry never saves twice | Saving the request first and adding photos after (a request could show without its photos) |
| 2026-12-06 | H3: notifications say what the request is about and its new status, never the description or the note; withdrawing tells nobody | F9's rule (no free text in notifications or emails) and F6's rule for withdrawing | Putting the note in the email |
| 2026-12-06 | H3: limits of 10 open requests and 5 new ones a day per tenancy | Stops a mistake or a quarrel from flooding the landlord side | No limits |
| 2026-12-07 | The pre-defense moves to 2026-12-13 (sir mainly reviews the project report); the code freeze moves to the evening of 2026-12-11, with no merges or migrations on 2026-12-12 and 13 | Sifat's decision, after the date changed | Keeping the 2026-12-09 freeze |
| 2026-12-07 | H4 is built now; team testing on 2026-12-09 and 10 (not during the Supabase maintenance on 2026-12-10, 17:00 to 19:00); merged before the freeze if it passes by the evening of 2026-12-10, otherwise after 2026-12-13 | Sifat's decision | Waiting until after the pre-defense |
| 2026-12-07 | H4's migration must leave the live site's code working when it runs before the merge: `record_rent_payment` keeps its arguments and gives H2's results without H4 rows, the job's reminders wait behind a switch, the new tables go with their tenancy | Sifat's rule: testing needs the migration on dev, and the merge may wait | A second migration at merge time; changing tenancies or the old functions' results |
| 2026-12-07 | H4: bills are lines on a month (electricity, gas, water, service charge, other with a name, a discount with a reason); one rent receipt covers the month's total, and the receipt keeps the month's lines as they were | A Dhaka tenant pays rent and bills together each month; a receipt must say what it covered and never change | A separate receipt per bill; bills outside the months |
| 2026-12-07 | H4: a discount or a removed line can never bring a month below what has been paid; a wrong line is removed, not deleted | The ledger never goes negative (H2's rule) and the tenant can trust the history | Credit carried to the next month; deleting lines |
| 2026-12-07 | H4: a rent change starts this month or later (up to 12 months ahead), never the first month and never a month with rent paid | Earlier months and every receipt keep their rent | Changing the rent of past months |
| 2026-12-07 | H4: the agreed due day is day 1 to 28 of the same month or of the next month; without one, the Act's 15th of the next month | Agreements in Dhaka use both ("by the 5th" of the month itself, or of the next); 28 exists in every month | Any day of the month; only the Act's rule |
| 2026-12-07 | H4: the due reminder goes to the tenant on the due day (or up to 3 days later), once per month, only when something is still due | A reminder on the day the Blueprint plan names; no repeats | Several reminders; reminders to the landlord side (Rent collection shows them) |
| 2026-12-07 | H4: Rent collection is worked out in the app from the same ledgers, one month at a time, with earlier months' dues and the building's occupied and free units | One rule for the ledger and the summary; no second copy of the money rules in SQL | A database report function; charts (future work) |
| 2026-12-06 | Print on Chrome for iPhone: keep the browser's print window, and show a note with Chrome's Share, Print and Safari when no print window opens within about a second | Chrome on iOS ignores window.print(); a server-made PDF is future work | A PDF made on the server; hiding the button on Chrome for iPhone |
| 2026-12-13 | H5: the DMP form follows the Tenant Registration Form on dmp.gov.bd (2016, 17 items) until the team sees a newer thana or CIMS form | The only form DMP publishes online; the CIMS paper form at the thana may differ (Sifat's choice) | Waiting for a paper form from the thana |
| 2026-12-13 | H5: the tenant fills in only what the app does not know; name, mobile, NID, photo, permanent address, home and landlord come from F8 and the tenancy | One source of truth; nothing typed twice | A full form typed again |
| 2026-12-13 | H5: the NID numbers of the domestic worker and the driver, a passport number and the post code are not stored; they print blank for writing by hand | The worker and the driver are not members and did not consent (PDPA 2026, the Blueprint's "as little NID data as possible") (Sifat's choice) | Storing them encrypted |
| 2026-12-13 | H5: the agreement comes in Bangla and English, like receipts; the landlord side prepares it, both sides print it and sign on paper | Sifat's choice; a digital signature is future work | Bangla only; an "I agree" step |
| 2026-12-13 | H5: the first party's father's name, NID (encrypted, optional) and address are saved once per member; a caretaker's ad leaves the owner's lines blank | Sifat's choice; the owner of a caretaker's ad is not on the platform | Typing them on every agreement; a caretaker typing the owner's NID |
| 2026-12-13 | H5: notice periods and the advance return days are typed by the landlord side or left blank, never filled in by default | The template leaves them blank on purpose until the Act's minimums are checked | Defaults of 30 or 60 days |
| 2026-12-13 | H5: when the advance is more than one month's rent, the agreement leaves out "not more than one month's rent" and the landlord side is warned | The printed agreement must not state something false; Section 10 still applies | Refusing to print |
| 2026-12-13 | H5: NID numbers on the papers show only the last 4 digits until a member presses Show NID numbers | F8's rule (full number only on Show) | Always printing them in full |
| 2026-12-13 | H6 is built now, right after H5's merge, with the same rules as H1 to H5 (new branch, PR, H6.md and its PDF) | Sifat's decision | Waiting for 2026-12-18 and 19 |
| 2026-12-13 | H6: a rent change notice also changes the rent on Bills and dues from that month, in one step; with an agreed notice period (H5), the new rent's first day must be at least that many days away | Sifat's choice: the notice and the ledger always agree, and the agreement's period is kept | A notice only, with the rent changed separately; leaving rent notices out |
| 2026-12-13 | H6: notices go to the whole building or to chosen units | Sifat's choice: a water or power cut often hits some floors only | Always the whole building |
| 2026-12-13 | H6: emergency alerts are emailed even to members who turned emails off; every other type keeps the switch | Sifat's choice: safety first | Respecting the switch for alerts too |
| 2026-12-13 | H6: the landlord side sees who has read each notice; alerts are closed as all clear or a false alarm and everyone is told; a red banner on every dashboard page while an alert is open; "I am safe" with a list everyone in the building sees | Sifat chose all four | Fewer of them |
| 2026-12-13 | H6: a notice reaches the tenants living there when it is posted (written down with it); a tenant who moves in later does not see earlier notices | The read marks need a fixed list; old notices are about the time before the move | Showing every current notice to every current tenant |
| 2026-12-13 | H6: an alert's members are everyone in the building when it is sent; a second alert of the same kind while one is open joins it | Two people reporting the same fire must not double the messages | A new alert each time |
| 2026-12-13 | H6: limits of 20 notices per building a day and 3 alerts per member per building a day; an alert counts as closed 24 hours after it was sent | Stops a mistake or misuse from flooding a building; no stale banners | No limits; a scheduled job to close alerts |
| 2026-12-13 | H6: alerts show 999 first and the tenants' numbers to the landlord side; tenants do not see each other's numbers | 999 reaches police, fire service and ambulance; the landlord side already has the tenants' numbers | Showing everyone's number to everyone |
| 2026-12-23 | Admins are told in the app and by email when an ad enters the review queue: one notification per admin and ad while it is unread, marked read for all admins once one decides | Found while preparing the defense: a waiting ad told nobody, so a new member could wait until an admin happened to look (Sifat's decision) | A daily summary email; leaving it to the dashboard's count |
| 2026-12-24 | The check for a mobile number in an ad's text keeps the spaces and allows them inside the number, instead of removing them first | "... in Mirpur 12" followed by a number became one long number and was missed; found in the admin review alerts test | Checking only the description |

## 11. Open questions
- Submission deadlines and the marking scheme for CSE 400.
- Confirm teammate ownership (section U4), Mollika's full student ID, and name spellings for the report.
- Public product name: House Manager, or a Bangla brand name.
- Verify the Mirpur thana and area list against the current DMP list.
- Lawyer review of the rights page wording before production, and of the Terms and Privacy pages before charging money or launching outside the course (written in F12 from the Blueprint and the Act, not by a lawyer).
- Photo sizes: search cards and the home page load the full photo (longest side 1600 px). For production, also save a small copy (about 600 px) at upload, or use an image service, so search pages on phones download less.
- Google Search Console needs the HTML tag code on Vercel (`GOOGLE_SITE_VERIFICATION`, SETUP.md 8.10); with your own domain later, verify the domain instead.
- Duplicate buildings: two people may add the same building (for example two subletting tenants). For the course, only the creator and owner see a building's units. For production, plan a claim and merge flow where the real owner claims an unclaimed building.
- Reports from brand new accounts: three fresh accounts can hide any ad until an admin restores it. For production, consider counting only reports from accounts older than a day, or with a confirmed phone (F5 keeps the plan's rule).
- Requests on an ad that stops being live (hidden, rejected, expired) stay open until the member withdraws, the landlord declines them, or 14 days pass without a step or message (F10).
- Realtime at scale: every open dashboard listens for message changes, and Supabase checks each change against each listener. Fine for the course; beyond a few hundred people online at once, move to Broadcast with one private channel per member.
- Reporting a message: members cannot report an abusive message yet, and admins cannot read threads. Add a report button that shares that one message with admins (production; left out of F12 because it needs a database change).
- Cancelling a confirmed tenancy before move-in (section 1.5: the NID data and photo are deleted then). H1 ends tenancies ("The tenant never moved in" is one of the reasons) but keeps the NID details; deleting them on a cancellation also needs the photo removed from the private bucket through the Storage API. The requests that were declined automatically stay declined; those members can send new requests once the unit is re-listed.
- On a mess, a request for more people than the seats left stays open after other seats are taken; the landlord sees why no offer can be made and can decline it. Declining it automatically would also stop the member from asking again with fewer people.
- Rent adjustments: H4 covers a part first month and a waived month (a discount line) and a rent change from a month on. Still open: a receipt for advance money returned (or the advance set against the last month), and money paid over a month's total carried to the next month.
- Rent receipts are signed only on paper (a signature line on the printed copy). A digital signature or a verification link on the receipt is future work.
- Account deletion: tenancies keep both profiles (deleting them is blocked). When account deletion is built, decide what happens to tenancies and NID data (PDPA 2026).
- Unread notifications are kept for good (read ones go after 90 days, F10). If a member never opens the site, decide later whether to drop very old unread ones.
- Supabase Cron needs the setup in SETUP.md 8.9 on each project; until then, timed steps happen when an admin presses **Run now** or someone next touches the ad, and the job's emails wait for the next action on the site.
- Inviting caretakers: the invitation shows the building's name to whoever signs in with the typed email. For production, consider showing the owner the invitee's name before sending, or an expiry for waiting invitations.
- Paused ads still expire on their date; consider pausing the 30 day clock if posters ask.
- Gmail's limit (about 500 emails a day) and spam filtering are fine for the course; production needs a domain and Resend or Brevo (SETUP.md 6.2 and 8.8).
- New messages are not emailed. If members miss replies, consider one email when a thread gets its first unread message after a quiet day.
- Visits (F11): one member per time. A mess owner may want group visits (several members at one time), and an owner with several flats in one building may want one set of times for all of them. Consider a capacity per time and times per building if landlords ask; also an "add to calendar" link for members.

---
## University sections

## U1. SRS (IEEE 830 outline)

### 1. Introduction
- **Purpose:** defines the requirements for the TO-LET module of House Manager, for the CSE 400 team, the course teacher and the evaluation board.
- **Scope:** a bilingual web platform where owners, caretakers and subletting tenants post residential rental ads in Bangladesh, starting in Mirpur, and members send rental requests that end in a confirmed tenancy. Rent collection and tenancy management are in House Manage and are out of scope.
- **Definitions:** Ad or listing (a rental advertisement), Advertiser (member who posts), Seeker (member who requests), Request, Offer, Tenancy, Thana, DMP (Dhaka Metropolitan Police), NID (national identity card), RLS (Row Level Security), PDPA (Personal Data Protection Act 2026).
- **References:** Bari Bhara Blueprint, Premises Rent Control Act 1991, DNCC rent guidelines (January 2026), Personal Data Protection Act 2026, IEEE 830.
- **Overview:** section 2 describes the product, section 3 lists requirements.

### 2. Overall description
- **Product perspective:** a new web system, first of two modules. It hands confirmed tenancies to House Manage.
- **Product functions:** browse and search ads, post ads, moderate ads, send and manage requests, message, offer and confirm, notify.
- **User characteristics:** landlords may be older and less technical (needs a simple Bangla step-by-step form). Seekers are mostly young, mobile-first, often bachelors. Admins are trained team members.
- **Constraints:** free hosting tiers, Bangla and English, mobile-first, PDPA 2026, no payments in this release.
- **Assumptions and dependencies:** Supabase, Vercel and OpenStreetMap stay available on free tiers. Users have email or a Google account.
- **Apportioning of requirements:** phone OTP, payments and commercial ads are deferred. Viewing slots were built in F11.

### 3. Specific requirements

**External interfaces:** web UI from 360px wide upward, Supabase API, Google OAuth, SMTP email, OpenStreetMap tiles.

**Functional requirements**

| ID | Requirement | Priority | Feature |
|---|---|---|---|
| FR1 | The system shall let visitors browse active ads without an account | High | F4 |
| FR2 | The system shall show an ad detail page with an approximate pin and without the exact address or phone for visitors | High | F3 |
| FR3 | The system shall let a user register with email and password and confirm the email | High | F1 |
| FR4 | The system shall let a user sign in with Google | High | F1 |
| FR5 | The system shall let users switch between Bangla and English and remember the choice | High | F1 |
| FR6 | The system shall let members edit name, photo and phone | Medium | F1 |
| FR7 | The system shall let members create an ad with a step-by-step form and save drafts | High | F2 |
| FR8 | The system shall require a building location as division, district, thana and area, and a map pin | High | F2 |
| FR9 | The system shall warn when advance exceeds one month's rent | Medium | F2 |
| FR10 | The system shall require owner consent for tenant sublets and the owner's name for caretakers | Medium | F2 |
| FR11 | The system shall require 4 to 8 photos, compressed before upload | High | F3 |
| FR12 | The system shall show exact address and allow phone reveal only to logged-in members, limited to 20 reveals a day | High | F3 |
| FR13 | The system shall let users search by area or keyword | High | F4 |
| FR14 | The system shall filter by rent range, type, tenant type, bedrooms, amenities, gas and available date | High | F4 |
| FR15 | The system shall sort by newest and by rent | Medium | F4 |
| FR16 | The system shall show results on a map | Medium | F4 |
| FR17 | The system shall run automatic checks when an ad is submitted | High | F5 |
| FR18 | The system shall send a new member's first ad to review and publish trusted members' ads directly | High | F5 |
| FR19 | The system shall let members report an ad and hide it after 3 reports | High | F5 |
| FR20 | The system shall let admins approve, reject, hide, restore ads and ban users | High | F5 |
| FR21 | The system shall let members send a request with household details | High | F6 |
| FR22 | The system shall let advertisers shortlist or decline requests | High | F6 |
| FR23 | The system shall share the seeker's phone only after shortlisting | High | F6 |
| FR24 | The system shall let seekers withdraw requests and limit open requests to 10 | Medium | F6 |
| FR25 | The system shall provide a live message thread per request | Medium | F7 |
| FR26 | The system shall let advertisers make offers limited by the ad's open slots, valid for 48 hours | High | F8 |
| FR27 | The system shall let seekers accept an offer by submitting NID number, photo and permanent address with consent | High | F8 |
| FR28 | The system shall create a tenancy, update availability and decline other requests in one transaction | High | F8 |
| FR29 | The system shall notify users in the app and by email of request and moderation events | Medium | F9 |
| FR30 | The system shall let members save ads | Low | F10 |
| FR31 | The system shall let advertisers edit, pause, renew and mark ads rented, and expire ads after 30 days | Medium | F10 |
| FR32 | The system shall let advertisers publish viewing slots and shortlisted seekers book them | Low | F11 |
| FR33 | The system shall publish a sitemap and share previews for active ads | Medium | F12 |
| FR34 | The system shall let members add buildings and units once and choose them for later ads | High | F2 |
| FR35 | The system shall store house rules, facilities and nearby places on the building and show them on every ad in it | Medium | F2 |
| FR36 | The system shall let a building owner add caretakers as building managers | Low | F10 |
| FR37 | The system shall let advertisers re-list a vacant unit with its previous details and photos pre-filled | Medium | F10 |

**Performance:** ad and search pages load in under 3 seconds on a 4G phone. Search returns in under 1 second for 5,000 ads.

**Design constraints:** Next.js, Supabase, Vercel free tiers. All text in translation files.

**Software system attributes:**
- Security: RLS on every table, NID encrypted with a server-only key, private bucket for tenant photos, rate limits on reveals and requests.
- Privacy: staged disclosure (section 1.5), consent before NID, deletion when a tenancy is cancelled.
- Usability: Bangla by default, works at 360px, wizard steps of no more than six fields each.
- Availability: best effort on free tiers, keep-alive job.
- Maintainability: TypeScript, migrations in Git, shared validation schemas.

**Other requirements:** a "Know your rights" page, terms and privacy pages in both languages.

## U2. UML diagrams

### U2.1 Use case diagram

```mermaid
flowchart LR
    V["Visitor"]
    M["Member"]
    A["Admin"]
    SYS["Scheduler"]
    M -.->|"is a"| V
    subgraph TOLET["TO-LET system"]
        UC1(["Browse and search ads"])
        UC2(["View ad on map"])
        UC3(["Sign up or log in"])
        UC4(["Post and manage ad"])
        UC15(["Manage buildings and units"])
        UC5(["Reveal address and phone"])
        UC6(["Report ad"])
        UC7(["Send request"])
        UC8(["Shortlist or decline request"])
        UC9(["Chat in thread"])
        UC10(["Make offer"])
        UC11(["Accept offer with NID"])
        UC12(["Review queue and reports"])
        UC13(["Ban user"])
        UC14(["Expire old ads and requests"])
    end
    V --> UC1
    V --> UC2
    V --> UC3
    M --> UC4
    M --> UC15
    M --> UC5
    M --> UC6
    M --> UC7
    M --> UC8
    M --> UC9
    M --> UC10
    M --> UC11
    A --> UC12
    A --> UC13
    SYS --> UC14
```

### U2.2 ER diagram
See section 5.

### U2.3 Sequence diagram: from request to tenancy

```mermaid
sequenceDiagram
    actor T as Seeker
    participant W as Next.js server
    participant DB as Supabase
    actor L as Advertiser
    T->>W: Send request with household details
    W->>DB: rpc send_request
    DB-->>L: Notify new request
    L->>W: Shortlist request
    W->>DB: rpc shortlist_request
    DB-->>T: Notify shortlisted, phone now shared
    T->>W: Message in thread
    W->>DB: Insert message
    DB-->>L: Realtime message
    L->>W: Make offer
    W->>DB: rpc make_offer, valid 48 hours
    DB-->>T: Notify offer received
    alt Seeker accepts within 48 hours
        T->>W: Accept with NID, photo, address, consent
        W->>W: Encrypt NID with server key
        W->>DB: rpc accept_offer
        DB->>DB: Create tenancy, mark unit occupied, decline others if full
        DB-->>L: Notify confirmed
        DB-->>T: Notify tenancy created
    else Offer expires
        DB-->>L: Notify offer expired, offer to another seeker
    end
```

### U2.4 Class diagram

```mermaid
classDiagram
    class Profile {
        +uuid id
        +string fullName
        +string preferredLocale
        +int trustLevel
        +bool isAdmin
        +updateProfile()
    }
    class Area {
        +int id
        +string nameEn
        +string nameBn
        +float centerLat
        +float centerLng
    }
    class Building {
        +uuid id
        +string name
        +string gas
        +HouseRules houseRules
        +approximatePin()
        +addUnit()
        +addManager()
    }
    class Unit {
        +uuid id
        +string label
        +UnitKind kind
        +int floorNo
        +int capacity
        +UnitStatus status
        +relist()
    }
    class Listing {
        +uuid id
        +ListingType type
        +PostedAs postedAs
        +int monthlyRent
        +float advanceMonths
        +int openSlots
        +ListingStatus status
        +submit()
        +renew()
        +markRented()
    }
    class ListingPhoto {
        +uuid id
        +string storagePath
        +int sortOrder
        +bool isCover
    }
    class RentalRequest {
        +uuid id
        +RequestStatus status
        +date moveInDate
        +shortlist()
        +decline()
        +withdraw()
        +makeOffer()
        +acceptOffer()
    }
    class Message {
        +uuid id
        +string body
        +datetime createdAt
    }
    class TenantVerification {
        +string nidEncrypted
        +string nidLast4
        +string photoPath
        +datetime consentAt
    }
    class Tenancy {
        +uuid id
        +date startDate
        +int monthlyRent
        +string status
    }
    class Report {
        +uuid id
        +string reason
        +string status
    }
    class ListingStatus {
        <<enumeration>>
        DRAFT
        PENDING_REVIEW
        ACTIVE
        RENTED
        EXPIRED
        REJECTED
        HIDDEN
    }
    class RequestStatus {
        <<enumeration>>
        PENDING
        SHORTLISTED
        OFFERED
        CONFIRMED
        DECLINED
        WITHDRAWN
        EXPIRED
    }
    Profile "1" --> "*" Building : owns or manages
    Building "*" --> "1" Area : located in
    Building "1" *-- "1..*" Unit : contains
    Unit "1" --> "*" Listing : advertised by
    Profile "1" --> "*" Listing : posts
    Unit "1" --> "*" Tenancy : rented through
    Listing "1" *-- "4..8" ListingPhoto : has
    Listing "1" --> "*" RentalRequest : receives
    Profile "1" --> "*" RentalRequest : sends
    RentalRequest "1" *-- "*" Message : contains
    RentalRequest "1" --> "0..1" TenantVerification : needs on accept
    RentalRequest "1" --> "0..1" Tenancy : creates
    Profile "1" --> "*" Report : files
    Listing "1" --> "*" Report : receives
    Listing --> ListingStatus
    RentalRequest --> RequestStatus
```

## U3. Deliverables and deadlines
Dates are to be filled in once the course schedule is known.

| Deliverable | Due date | Owner | Status |
|---|---|---|---|
| Project proposal | TBD | Sifat, all review | Not started |
| SRS | TBD | Sifat, Shihab | Draft in U1 |
| Design and UML | TBD | Ushno, Mollika | Draft in U2 |
| Prototype demo (F1 to F4) | TBD | All | Not started |
| Full implementation (F1 to F10) | TBD | All | Not started |
| Testing and results | TBD | Sulaiman | Not started |
| Final report | TBD | All, Sifat edits | Not started |
| Presentation and viva | TBD | All | Not started |

Suggested internal pace if no deadlines are set yet (two-week sprints):
- Sprint 1 (4 to 17 Oct): F1, start F2
- Sprint 2 (18 to 31 Oct): F2, F3, F4
- Sprint 3 (1 to 14 Nov): F5, F6
- Sprint 4 (15 to 28 Nov): F7, F8
- Sprint 5 (29 Nov to 12 Dec): F9, F10, F12, then F11 if time allows

## U4. Teammate feature ownership
Proposed split. Adjust it to each person's strengths.

| Feature | Owner | Notes |
|---|---|---|
| Team lead, schema, RLS, migrations, deploy | Samad Amin Sifat (20234103091) | Reviews every pull request touching the database |
| F6 and F8: requests, offer and confirm | Samad Amin Sifat | Hardest logic, database functions and NID encryption |
| F2 and F3: properties, post-ad wizard, photos, ad page | Maria Mastura Ushno (20234103070) | Works closely with the schema owner |
| F4 and F12: search, filters, map, SEO | Mollika Razin (072, full ID to confirm) | Owns Leaflet and the search query |
| F1, F7 and F9: auth, profile, i18n, messages, notifications | Shihab Ahmed (20234103104) | Starts first, F1 unblocks everyone |
| F5 and F10: moderation, admin panel, ad management | Sulaiman Khan (20234103249) | Also owns Playwright tests and the testing report |
