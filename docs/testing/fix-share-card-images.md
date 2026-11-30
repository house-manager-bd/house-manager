# Fix test steps: og:url and smaller card photos

Follow-up to the live checks in F12.md section 9 (2026-11-30):
1. The home page had no `og:url` (Facebook's Sharing Debugger warned). The home page and the sign-up page now set their own Open Graph values through `openGraphFor`, like the other public pages.
2. PageSpeed gave the live `/bn/ads` 86 on a phone: the first card loaded the full 1600px cover photo. Listing cards (search, map list, home page, saved ads) now use Next.js image optimization, so a phone gets a copy about 828px wide. `next.config.ts` allows only the listing-photos folder of our Supabase project, the widths 128, 256, 384, 640, 828, 1080 and 1600, quality 75, WebP, and keeps each copy 7 days. The ad page, the wizard and the dashboard still show the original photo.
3. Some ad covers have no width and height in the database, so Facebook showed no picture on the first share of "3 bedroom flat in Mirpur 10". Since F5 (2026-10-15) every new photo must have both, so only photos added during F3 and F4 testing lack them. No code change; Query 1 counts them.

No database change. Test on the pull request's Vercel preview, signed out unless a step says otherwise.

## 1. Card photos
| # | Step | Expected |
|---|---|---|
| 1.1 | Open `<preview>/bn/ads` on a phone or in Chrome DevTools device mode (360px wide) | Every card shows its photo, sharp, filling the box as before |
| 1.2 | DevTools, Network, filter **Img**, reload | Card photos come from `/_next/image?url=...listing-photos...&w=640` or `w=828` (`w=1080` on a 3x phone), each well under 100 KB. The first card's photo loads first |
| 1.3 | Widen the window to a computer (1280px or more) and reload | Photos still sharp; the requests use `w=640` or smaller (3 columns, about 280px each) |
| 1.4 | Hover a card on a computer | The photo zooms slightly, as before |
| 1.5 | `<preview>/bn`, "Latest ads" | Photos load through `/_next/image`, sharp |
| 1.6 | Map view on `/bn/ads`, tap a marker | The small card in the pop-up shows its photo (`w=256` or `w=384`) |
| 1.7 | Sign in as M1, Dashboard, Saved ads (save one ad first if the list is empty) | Photos show as on the search page |
| 1.8 | Open an ad page | The gallery still loads the original photo (address ends in `.webp`, no `/_next/image`) |
| 1.9 | Ads without photos (if any) | "No photo" box as before |
| 1.10 | Phone width 360px on `/bn/ads` and `/bn` | Nothing wider than the screen |

## 2. Open Graph
| # | Step | Expected |
|---|---|---|
| 2.1 | `<preview>/bn`, Ctrl+U, Ctrl+F `og:url` | `<meta property="og:url" content="https://house-manager-rho-eight.vercel.app/bn">` |
| 2.2 | Same page, Ctrl+F `og:image` | `/og-bn.png` with width 1200 and height 630, as before |
| 2.3 | `<preview>/en` | `og:url` ends in `/en`, `og:image` is `/og-en.png` |
| 2.4 | `<preview>/bn/signup`, Ctrl+F `og:url` | Ends in `/bn/signup`; `og:title` is the sign-up title |

## 3. Speed (optional on the preview)
| # | Step | Expected |
|---|---|---|
| 3.1 | PageSpeed Insights (Mobile) on `<preview>/bn/ads` | Performance higher than before or the same; SEO shows "blocked from indexing" (previews are closed, expected). The real comparison is 4.2 |

## 4. After the merge (live site)
| # | Step | Expected |
|---|---|---|
| 4.1 | Facebook Sharing Debugger, `https://house-manager-rho-eight.vercel.app/bn`, **Scrape Again** | The og:url warning is gone (fb:app_id may still be listed; not needed) |
| 4.2 | PageSpeed Insights (Mobile), live `/bn/ads`, twice | Performance above 86 (the 2026-11-30 result); LCP better than before |
| 4.3 | After a day or two: Vercel, house-manager, **Usage**, Image Optimization | A few hundred transformations at most, far below 5,000 a month |

## Query 1: photos without a size (SQL Editor, read only)
```sql
select l.status, count(*) as photos, count(distinct p.listing_id) as ads,
       min(p.created_at)::date as first, max(p.created_at)::date as last
from public.listing_photos p
join public.listings l on l.id = p.listing_id
where p.width is null or p.height is null
group by l.status;
```
Expected: only a few rows, all with dates before 2026-10-15 (F3 and F4 testing). Facebook shows these ads' covers after a second "Scrape Again"; no fix needed for test data.
