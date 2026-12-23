# Test steps: admins hear when an ad waits for review

Until now an ad that went to the review queue told nobody: an admin only saw it after opening the dashboard or the queue. Now every admin gets a notification in the bell and by email, with a button to the review queue.

Rules:
- Every way into the queue counts: a new ad, an edit of a live ad that sets off a check, and a photo that is also on another ad.
- The admin who posted the ad is not told (nobody can approve their own ad), and neither are suspended admins.
- No repeats: when the poster takes the ad back and sends it in again while an admin's notification is still unread, that admin gets nothing new.
- When one admin decides, the other admins' unread notifications about that ad are marked read, and emails not sent yet are skipped. The same happens when the poster takes the ad back, fixes it and it goes live without a check.
- The switch **Send my notifications by email too** on the Notifications page works for these emails like for the others.

Database: `supabase/migrations/20261223200000_admin_review_alerts.sql` (one new notification type and a new version of the function `notify_listing_change`; no new table). It is safe to run twice, and the live site keeps working with it before the merge (the live site's bell shows the new notifications without proper text until then).

Second migration: `supabase/migrations/20261224001000_fix_phone_in_text.sql`. Step 4.2 found an older bug (since F5): a mobile number in the text was missed when a digit stood before or after it, for example the title "3 bedroom flat in Mirpur 12" and a description that starts with the number. The check now finds those too (new internal function `text_has_mobile`, used by `compute_listing_flags`). Safe to run twice; ads that are live already are not checked again.

## Before you start
- Supabase, organization House Manager, project house-manager-dev, **SQL Editor**, new query: paste the whole first migration file, **Run**, then the second one in a new query. Then Query 0 (expect `true` three times).
- Supabase Cron can stay on. If the live site takes an email of the new type first, it leaves it for the preview, which sends it on a later run (after 5 minutes).
- Test on the pull request's preview, not on the live site.
- Accounts: **N** (`housemanagerbd+n@gmail.com`, landlord), **ADM** (`+admin1`) and **ADM2** (`+admin2`), both admins. Use two browsers, or a normal and an Incognito window. All emails arrive in housemanagerbd@gmail.com; the **To:** line shows whose it is.
- Never use a demo account for these steps.

```sql
-- Query 0: is the migration applied?
select
  (select pg_get_constraintdef(oid) like '%ad_needs_review%' from pg_constraint where conname = 'notifications_type_check') as new_type,
  (select prosrc like '%ad_needs_review%' from pg_proc where proname = 'notify_listing_change') as new_function,
  (select prosrc like '%text_has_mobile%' from pg_proc where proname = 'compute_listing_flags') as phone_check_fixed;
```

## 1. A new ad waits
| # | Step | Expected |
|---|---|---|
| 1.1 | ADM: open the preview's **Dashboard** and leave it open | The bell has no number, or one from earlier tests |
| 1.2 | N: add a building `TEST Alert House` with flats `1A` and `2A`, and post an ad for `1A` (4 photos, title of your choice) | "Waiting for review" (Query B put N back to a new member). If it goes live at once, run Query B of demo-setup.md and start again |
| 1.3 | ADM: look at the bell without reloading | The number goes up by 1 within a few seconds |
| 1.4 | Project Gmail | Two emails, **To:** `+admin1` and `+admin2`, "An ad is waiting for review" (or in Bangla, by each admin's language), with the ad's title. No phone number or address in them. None for N |
| 1.5 | ADM: open the bell | "An ad is waiting for review" with the ad's title, marked unread. Do not open it yet |

## 2. No repeats
| # | Step | Expected |
|---|---|---|
| 2.1 | N: **My ads**, take the waiting ad back, and send it in again without changes | "Waiting for review" again |
| 2.2 | ADM: the bell, and the project Gmail | Still one notification about this ad, and no new email |

## 3. One admin decides
| # | Step | Expected |
|---|---|---|
| 3.1 | ADM: open the notification | The review queue opens, the ad is in it, and the bell's number goes down |
| 3.2 | ADM: **Reject** with a reason | N gets "Your ad was rejected", as before |
| 3.3 | ADM2: log in on the preview, open the bell | The notification about this ad is there, already read |
| 3.4 | N: take the rejected ad back, change the title, and send it in | ADM and ADM2 each get a new notification and email |
| 3.5 | ADM2: press the button in the email | The preview's review queue opens (log in if asked) |
| 3.6 | ADM2: **Approve** | N gets "Your ad is live". The bells of ADM and ADM2 have nothing unread about this ad |

## 4. Ads that need no check, and edits
| # | Step | Expected |
|---|---|---|
| 4.1 | N: post an ad for `2A` with a made-up phone number and photos no other ad uses | It goes live at once. No admin notification or email. If it waits instead, a check found something: ADM sees it in the review queue under **Why it is here** (often a photo that is also on another ad, or a number another member uses). Go on with 4.1b |
| 4.1b | Only if 4.1 waited. N: **Take back and edit**, change what was found (new photos or another number), and send it in | It goes live at once. ADM and ADM2 get nothing new, and their notification about this ad is now read |
| 4.2 | N: edit this live ad (keep the title ending in "Mirpur 12"), start the description with a made-up mobile number such as `01712345678`, **Save** | The ad waits for review, with "A phone number is written in the text" under **Why it is here**. ADM and ADM2 get a notification and an email |

## 5. Emails off, phone, language
| # | Step | Expected |
|---|---|---|
| 5.1 | ADM: Notifications, switch **Send my notifications by email too** off. ADM2: reject the ad of 4.2. N: take it back, remove the number, send it in | ADM sees the notification in the bell but gets no email; ADM2 gets both |
| 5.2 | ADM: switch the emails on again | "Emails are on." |
| 5.3 | ADM: the Notifications page on a phone (360px), in Bangla and in English | The whole text is in one language, and nothing is wider than the screen |

## 6. Clean up, and after the merge
- Run **Query B** of `docs/testing/demo-setup.md`. No new step is needed: these notifications go with their ad. Expected: only the demo data is left.
- After the merge and a green production deploy: open the live site as ADM and check that the bell opens without errors.

Checked before the pull request (2026-12-23): typecheck, lint and production build; all migrations on a local Postgres 16, this one run twice; 40 database checks (who is told, no repeats, an ad taken back and fixed, both decisions, a ban, an admin's own ad, a trusted member's ad, a small and a flagged edit, emails off, read rights, the exact text of 4.2), 22 texts with and without a mobile number; both emails rendered in Bangla and English.
