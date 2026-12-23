# SETUP.md: House Manager accounts and tools
Last updated: 2026-11-02
Put this file in the repo at docs/SETUP.md.

Free tiers and dashboard menus change often. If a button name differs slightly from this guide, look for the closest match.

## Who does what

| Step | Who | Time |
|---|---|---|
| 0. Project Gmail | Sifat | 10 min |
| 1. GitHub (old repo, organization, new repo) | Sifat, then teammates accept invites | 20 min |
| 2. Tools on each laptop | Everyone | 30 min |
| 3. Supabase (dev and demo projects) | Sifat | 20 min |
| 4. Vercel | Sifat | 5 min |
| 5. Google sign-in | Sifat | 20 min |
| 6. Email sending (SMTP) | Sifat | 15 min |
| 7. Secrets and the .env file | Sifat shares, everyone uses | 10 min |

---

## 0. Create a project Gmail (Sifat)

Create one Gmail account for the project, for example `housemanager.bubt@gmail.com`. It will own the Google sign-in setup and send the sign-up emails. Using a project account keeps your personal Gmail out of it, and the team can keep using it after the course.

- Turn on 2-Step Verification for it (Google Account, Security). Step 6 needs this.
- Save its password in a password manager (Bitwarden free works).

---

## 1. GitHub

### 1.1 The old Flutter repo
You already own `gitsifat091/house-manager` (Flutter). Keep it, but rename it so the names don't get confusing:

1. Open the repo on GitHub, go to **Settings**, then **General**.
2. Change **Repository name** to `house-manager-flutter` and click **Rename**. GitHub redirects old links automatically.
3. If you will not work on it again, scroll down to **Danger Zone** and click **Archive this repository**. It becomes read-only, and you can unarchive it any time. If it might become the future House Manager mobile app, leave it unarchived.

### 1.2 Why the new repo goes in a public organization
Vercel's free Hobby plan has two limits that matter for a team of five:
- It cannot deploy a **private** repo owned by a GitHub **organization**. Public organization repos are allowed.
- For a **private** repo, only the Hobby account owner's commits trigger deployments. Your teammates' pushes would be blocked.

A **public repo inside a free GitHub organization** avoids both, and gives all five of you a project for your GitHub profiles. Public is safe as long as secrets never go into the code (section 7). If you later run this as a business, move to a private repo with a paid plan.

### 1.3 Create the organization and repo
1. Click your profile picture, **Your organizations**, **New organization**, choose **Free**.
2. Name it, for example `house-manager-bd`. Contact email: the project Gmail. Choose "My personal account".
3. Invite members: Ushno, Mollika, Shihab, Sulaiman (by GitHub username or email). Give them the **Member** role, you stay **Owner**.
4. In the organization, click **New repository**:
   - Name: `house-manager`
   - Visibility: **Public**
   - Tick **Add a README**
   - **.gitignore template**: Node
   - License: MIT, or none if sir prefers
5. In the repo, go to **Settings**, **Rules**, **Rulesets**, **New branch ruleset**:
   - Name: `protect-main`, Enforcement: Active, Target: default branch
   - Tick **Require a pull request before merging**, required approvals: 1
   - Tick **Block force pushes**
   - Save. Now nobody can push straight to `main`, every change goes through a reviewed pull request.
6. Create a `docs` folder and add `PROJECT_PLAN.md` and this `SETUP.md` (use **Add file**, **Upload files**, through a pull request).

**Each teammate:** accept the organization invite from email or github.com/orgs/house-manager-bd.

---

## 2. Tools on every laptop (everyone, Windows)

1. **Node.js 24 LTS** from nodejs.org, the Windows Installer (.msi). Choose the version marked LTS. Node 26 becomes LTS on 28 October 2026. Staying on 24 is fine for this project, just make sure all five of you use the same major version.
2. **Git for Windows** from git-scm.com. Keep the default options. When asked for the default editor, choose VS Code.
3. **VS Code** from code.visualstudio.com. Install these extensions: ESLint, Prettier, Tailwind CSS IntelliSense, Supabase, GitHub Pull Requests, Mermaid preview (any "Markdown Preview Mermaid Support").
4. Open **Git Bash** or the VS Code terminal and set your identity. Use the **same email as your GitHub account**, or your commits will not link to you:
   ```
   git config --global user.name "Your Name"
   git config --global user.email "your-github-email@example.com"
   ```
5. Check everything works:
   ```
   node -v
   npm -v
   git --version
   ```
   You should see v24.x, a version number for npm, and a Git version.
6. Clone the repo:
   ```
   git clone https://github.com/house-manager-bd/house-manager.git
   cd house-manager
   code .
   ```
   The first push will open a browser window to sign in to GitHub. Approve it.

---

## 3. Supabase (Sifat)

### 3.1 Sign up and create the projects
1. Go to supabase.com, click **Start your project**, **Continue with GitHub**.
2. Create an organization named `House Manager`, type Personal or Educational, plan **Free**. If you already have another organization (for example a personal one), still create this new one from the organization switcher at the top left, so teammates you invite only see House Manager projects.
3. Click **New project**:
   - Name: `house-manager-dev`
   - Database password: click **Generate a password**, then save it in the password manager right away. You will rarely need it, but it cannot be shown again.
   - Region: **Southeast Asia (Singapore)**, closest to Dhaka.
   - Click **Create new project** and wait 1 to 2 minutes.
4. The free plan allows **two active projects in total, across every organization where you are Owner or Admin**. Projects you already have elsewhere count. Paused projects do not.
   - **dev**: everyone builds and tests here, data can be messy. Create it now.
   - **demo**: only for the live site and the viva, with clean sample data. If you have a free slot, create `house-manager-demo` now. If your slots are full, skip it for now: F1 deploys against dev, and before the prototype demo either pause an unused project or let a teammate create the demo project in their own account and invite you.

### 3.2 Invite the team
**Organization settings**, **Team**, **Invite**: add the four teammates with the **Developer** role. If the free plan does not offer invites when you try, share dashboard access only when needed. Teammates only need the public keys from section 7 to code.

### 3.3 Note the keys (both projects)
**Project Settings**, **API Keys**:
- **Project URL**: like `https://abcdxyz.supabase.co`. The part before `.supabase.co` is the **project ref**. Note it, Google sign-in needs it.
- **Publishable key** (starts with `sb_publishable_`, older projects call it the `anon` key): safe to use in the browser, because Row Level Security protects the data.
- **Secret key** (starts with `sb_secret_`, older name `service_role`): bypasses all security. **Never** put it in the code, in chat, or in a screenshot. F1 does not need it.

### 3.4 Auth settings (both projects)
1. **Authentication**, **URL Configuration**:
   - Site URL: `http://localhost:3000` for dev. For demo, set it to the Vercel address after F1 deploys.
   - Redirect URLs: add `http://localhost:3000/**`. After F1, also add your Vercel address with `/**` at the end.
2. **Authentication**, **Sign In / Providers**, **Email**: keep it enabled.
   - In **dev**, you can turn off **Confirm email** for the first days, so testing sign-up does not need an inbox. Turn it back on once step 6 is done.
   - In **demo**, keep **Confirm email** on.

### 3.5 Things to remember
- A free project **pauses after about 7 days without activity**. Open the dashboard before every demo and the viva. F12 adds a weekly keep-alive job.
- Free database is about 500 MB, storage about 1 GB. Plenty for the course.

---

## 4. Vercel (Sifat)

1. Go to vercel.com, **Sign Up**, choose **Hobby**, **Continue with GitHub**.
2. When asked, install the **Vercel GitHub app**. Choose the `house-manager-bd` organization and select **Only select repositories**, then `house-manager`.
3. Stop here. You will import the project during F1, when there is code to deploy.

Only you need a Vercel account. Every pull request will automatically get a preview link.

New Vercel projects protect preview links with a Vercel login, so only your own Vercel account can open them (a teammate, or a second browser window used for another test account, sees "Log in to Vercel" or "You Need Access"). Turn this off once, after the project is imported in F1: Vercel, project **house-manager**, **Settings**, **Deployment Protection**, switch off **Vercel Authentication** (Require Log In), **Save**. This exposes nothing new: previews use the same Supabase database as the live site, which is public anyway, and admin pages check the account in the database. (Done for house-manager on 2026-10-16.)

---

## 5. Google sign-in (Sifat, using the project Gmail)

### 5.1 Google Cloud project
1. Sign in to console.cloud.google.com with the **project Gmail**.
2. Top bar, project picker, **New project**: name `House Manager`, no organization. Create it and select it.

### 5.2 Consent screen (Google Auth Platform)
1. Search the top bar for **Google Auth Platform** and open it. Click **Get started**.
2. **App information**: app name `House Manager`, user support email: the project Gmail.
3. **Audience**: **External**.
4. **Contact information**: the project Gmail. Agree to the policy and click **Create**.
5. **Data Access**, **Add or remove scopes**: tick `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. Save. These are basic scopes and need no Google review.
6. **Audience**, **Test users**, **Add users**: add all five team members' Gmail addresses. While the app is in **Testing** mode, only these people can sign in with Google.
7. Before the demo, go to **Audience** and click **Publish app** so anyone can sign in. Do not upload a logo yet, because a logo can trigger a brand review.

### 5.3 OAuth client
1. In Supabase, open the **dev** project, **Authentication**, **Sign In / Providers**, **Google**. Copy the **Callback URL** shown there. It looks like `https://<dev-ref>.supabase.co/auth/v1/callback`. Do the same for the **demo** project.
2. Back in Google Auth Platform, **Clients**, **Create client**:
   - Application type: **Web application**
   - Name: `House Manager Web`
   - **Authorized JavaScript origins**: `http://localhost:3000`. After F1, add your Vercel address, for example `https://house-manager.vercel.app`.
   - **Authorized redirect URIs**: paste both callback URLs (dev and demo).
   - Click **Create**.
3. Copy the **Client ID** and **Client secret** into the password manager. Download the JSON too, since Google may not show the secret again.

### 5.4 Connect to Supabase (both projects)
In each Supabase project: **Authentication**, **Sign In / Providers**, **Google**:
- Enable it, paste the Client ID and Client secret, click **Save**.

You can test it properly in F1, once there is a "Sign in with Google" button.

---

## 6. Email sending (Sifat)

### 6.1 Why this is needed
Supabase's built-in email sender is for testing only: about **2 emails per hour**, and only to members of your Supabase organization. Real users would never get their confirmation email. You need your own SMTP sender.

### 6.2 Which service
- **Resend** (free: 3,000 emails a month, 100 a day) and **Brevo** (free: 300 a day) are the better long-term options, but both expect you to verify a **domain** you own. Without a domain, sending to other people either fails or lands in spam.
- **For now, use the project Gmail's SMTP** with an app password. It is free, needs no domain, and allows a few hundred emails a day, far more than the course needs.
- When you buy a domain later, switch to Resend or Brevo. Only the SMTP settings change, no code changes.

### 6.3 Create a Gmail app password
1. Sign in to myaccount.google.com with the project Gmail.
2. **Security**, make sure **2-Step Verification** is on.
3. Search the account settings for **App passwords**. Create one named `Supabase`.
4. Google shows a 16-character password. Save it in the password manager. It works like a password for the whole mailbox, so never share it in chat.

### 6.4 Connect it to Supabase (both projects)
**Authentication**, then **Emails** (or **Settings**), **SMTP Settings**, enable **Custom SMTP**:

| Field | Value |
|---|---|
| Sender email | the project Gmail |
| Sender name | House Manager |
| Host | smtp.gmail.com |
| Port | 587 |
| Username | the project Gmail |
| Password | the 16-character app password |

Save. Then check **Authentication**, **Rate Limits**: the email limit starts at about 30 per hour, which is fine.

**Test:** **Authentication**, **Users**, **Add user**, **Send invitation** to a teammate's email. If it arrives, email works. If it lands in spam, mark it "Not spam" once. Now turn **Confirm email** back on in dev (section 3.4).

---

## 7. Secrets and the .env file

### 7.1 What is secret and what is not
| Value | Secret? | Where it lives |
|---|---|---|
| Supabase project URL | No | `.env.local`, Vercel |
| Supabase publishable key | No (safe in the browser) | `.env.local`, Vercel |
| Supabase secret key | **Yes** | Supabase dashboard only, Vercel later if a feature needs it |
| Database password | **Yes** | Password manager |
| Google client secret | **Yes** | Supabase dashboard only |
| Gmail app password | **Yes** | Supabase dashboard only |
| NID encryption key (F8) | **Yes** | Vercel env vars, never in the repo |
| Gmail app password for the app's emails (F9) | **Yes** | Vercel env vars (`SMTP_PASSWORD`), never in the repo |
| Email worker secret (F9) | **Yes** | Vercel env vars (`EMAIL_WORKER_SECRET`); only its hash is in the database |

For F1, teammates only need the **dev** project URL and **dev** publishable key. Sifat can share those in the team group. Everything marked secret stays with Sifat and the dashboards.

### 7.2 The files (created in F1)
- `.env.example` is committed, with names but no values:
  ```
  NEXT_PUBLIC_SUPABASE_URL=
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
  ```
- `.env.local` is **never** committed. Each person copies `.env.example` to `.env.local` and fills in the dev values. The Node `.gitignore` already ignores it.
- The **demo** project's values go only into Vercel's **Environment Variables** settings.

### 7.3 If a secret leaks
If a secret key, app password or client secret ever gets committed or posted, **rotate it immediately** (create a new one, delete the old one). Deleting the commit is not enough, because a public repo's history is copied by bots within minutes.

---

## 8. After the F1 code is merged (Sifat)

### 8.1 Run the F1 migration on dev
Supabase dashboard, **dev** project, **SQL Editor**, **New query**. Paste the whole of `supabase/migrations/20261003120000_f1_profiles.sql` and click **Run**. It creates `profiles`, `profile_private`, the sign-up trigger and the `avatars` storage bucket, all with RLS. Run it **once** per project (dev now, demo later).

Check: **Table Editor** shows `profiles` and `profile_private` with a green "RLS enabled" label, and **Storage** shows a public `avatars` bucket.

### 8.2 Import the project into Vercel
1. vercel.com, **Add New**, **Project**, pick `house-manager-bd/house-manager`, **Import**.
2. Framework preset: Next.js (detected). Leave build settings as they are.
3. **Environment Variables** (until the demo project exists, use the **dev** values):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_SITE_URL` = the address Vercel gives you, for example `https://house-manager-bd.vercel.app` (you can set it after the first deploy and redeploy).
4. **Deploy**. Note the address.
5. Settings, General, **Node.js Version**: 24.x, to match everyone's laptop.

### 8.3 Allow the new address everywhere
- Supabase (dev), **Authentication**, **URL Configuration**, **Redirect URLs**: add `https://<your-vercel-address>/**` and, for pull request previews, `https://house-manager-*.vercel.app/**` (check one preview link's address and adjust the pattern if it looks different).
- Google Auth Platform, **Clients**, `House Manager Web`, **Authorized JavaScript origins**: add `https://<your-vercel-address>`. The redirect URI stays the Supabase callback.

### 8.4 Email templates that work on phones (recommended)
By default, the confirmation link only works in the same browser that signed up. Someone who signs up in Chrome but opens the email in the Gmail app gets "link expired". These templates fix that. Supabase, **Authentication**, **Emails**, **Templates**:

**Confirm signup**, subject `হাউস ম্যানেজার অ্যাকাউন্ট নিশ্চিত করুন`:
```html
<h2>হাউস ম্যানেজারে স্বাগতম</h2>
<p>অ্যাকাউন্ট খোলা শেষ করতে নিচের লিংকে চাপুন।</p>
<p>Welcome to House Manager. Tap the English link below to finish creating your account.</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">নিশ্চিত করুন</a></p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Confirm my account</a></p>
```

**Reset password**, subject `হাউস ম্যানেজারের পাসওয়ার্ড নতুন করে সেট করুন`:
```html
<p>নতুন পাসওয়ার্ড দিতে নিচের লিংকে চাপুন। আপনি অনুরোধ না করলে এই ইমেইলটি উপেক্ষা করুন।</p>
<p>Tap the English link below to set a new password. If you did not ask for this, ignore this email.</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">পাসওয়ার্ড বদলান</a></p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Reset my password</a></p>
```

`{{ .RedirectTo }}` is the callback address the app sends (for example `http://localhost:3000/auth/callback?next=/bn/dashboard`). It already contains a `?`, so the template adds the rest with `&`. This only works when that address matches the Redirect URLs list (3.4 and 8.3). Otherwise Supabase falls back to the Site URL and the link breaks. The app works with both the default and these templates.

### 8.5 Make yourself an admin (F5)
SQL Editor: `update public.profiles set is_admin = true where id = (select id from auth.users where email = 'your@email.com');`
Repeat for each team member after they sign up. Nobody can do this from the app.
Admins see **Admin** in the avatar menu and the dashboard menu, which opens `/admin` (review queue, reports, members). Make at least two admins: nobody can approve their own ad. Every admin gets a notification and an email when an ad waits for review; an admin who does not want the emails turns them off on the Notifications page. To remove an admin, run the same query with `false`.

### 8.6 Live messages (F7)
Message threads update live through Supabase Realtime. Nothing needs switching on by hand: the F7 migration adds the `messages` table to the `supabase_realtime` publication, which every Supabase project has. To check, open **Database**, **Publications**, `supabase_realtime`: `messages` is listed (do this on the demo project too).
Leave **Project Settings**, **Realtime**, "private channels only" (or "Allow public access" switched on, depending on the dashboard version) as it is by default. The app listens on ordinary channels and relies on the table's read policy, so private-only mode would stop live updates. Pages still catch up when the window gets focus and every 15 seconds, so nothing is lost, only slower.
The free plan allows 200 Realtime connections at once (each open tab is one), far above what the course needs.
Since F8 the `rental_requests` table is in the same publication, so an offer, an acceptance or a decline shows on the other person's open page without reloading.

### 8.7 NID encryption key (F8)
When a member accepts an offer, the server encrypts their NID number before saving it (plan section 1.5). The key is a secret that lives only in Vercel and in each laptop's `.env.local`, never in the repo or the database. Without it, accepting an offer shows "Accepting offers is not set up on this site yet". Since H5 the same key also encrypts a landlord's own NID number for their rental agreements (nothing new to set up; never change the key, or both kinds of saved numbers become unreadable).

1. Make one key, once, on any laptop with Node:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
   It prints 44 characters ending in `=`. Save it in the password manager as "House Manager NID key".
2. Vercel, team `sifat14`, project `house-manager`, **Settings**, **Environment Variables**, **Create New**:
   - Type: **Secret** (not Config). A secret cannot be read again after saving, so the password manager copy is the only one.
   - Key: `NID_ENCRYPTION_KEY`. Never with `NEXT_PUBLIC_` in front, which would send it to every visitor's browser.
   - Value: the key from step 1, without quotes or spaces.
   - Note (optional): `Never change: saved NID numbers become unreadable. Copy in Sifat's password manager.`
   - Environments: open the list and tick **Production** and **Preview**. Leave Development off: Vercel does not allow secrets there, and laptops use `.env.local` (step 4).
   - **Save**. The list then shows the key twice, once for Production and once for Preview, each with a lock icon (the lock means Secret).
3. Redeploy the preview so the key is picked up: **Deployments**, the newest **Preview** row for the branch you test, **...** at the end of the row, **Redeploy**, then **Redeploy** again in the dialog. Do not use **Promote to Production**, and ignore the **Redeploy** button in the "Added Environment Variable" message (it redeploys production). A new commit on the pull request also works. Production picks the key up by itself with the next deployment from `main`.
4. On a laptop: add `NID_ENCRYPTION_KEY=<the same value>` to `.env.local` (next to `package.json`), then stop and start `npm run dev`. `git status` must not list `.env.local`.

Done for `house-manager` on 2026-11-01 (Production and Preview).

Keep the same key for good: a number encrypted with one key can only be read with that key, so a new key makes every saved NID unreadable ("This NID number could not be read"). Every deployment that uses the same Supabase project needs the same key (today Production and Preview both use the dev project). If the key ever leaks, the numbers are not exposed by the key alone (the database is needed too), but treat it like any other secret (7.3) and ask the team before changing it.

The tenant's photo goes to the private `tenant-docs` bucket, which the F8 migration creates. Check: **Storage** shows `tenant-docs` without the "Public" label. Photos open only through short-lived links for the tenant and the ad's landlord side.
### 8.8 Notification emails (F9)
Every notification also goes out by email (plan section 1.10). The Next.js server sends the emails through the project Gmail's SMTP, right after the action that caused them (a request, a shortlist, an offer, an answer, a moderation decision). The emails wait in the database (`notification_emails`), and the server takes them out with the **email worker secret**, so the app still needs no Supabase secret key. Without the settings below, notifications still appear in the app; their emails just wait, and are dropped once they are 24 hours old.

The settings (Vercel and `.env.local`, never the repo):

| Variable | Type on Vercel | Value |
|---|---|---|
| `SMTP_USER` | Config | `housemanagerbd@gmail.com` |
| `SMTP_PASSWORD` | Secret | a new Gmail app password (step 1) |
| `EMAIL_WORKER_SECRET` | Secret | a random secret (step 2) |

Optional, only to change the provider later (no code change): `SMTP_HOST` (default `smtp.gmail.com`), `SMTP_PORT` (default `465`) and `EMAIL_FROM` (default `SMTP_USER`).

1. **Gmail app password.** Sign in to myaccount.google.com with the project Gmail, search the settings for **App passwords**, create one named `House Manager app`. Use a new one, not the `Supabase` one from 6.3, so either can be removed without breaking the other. Google shows 16 letters in four groups (the spaces do not matter). Save it in the password manager as "House Manager app password (emails)".
2. **Worker secret.** On any laptop with Node:
   ```
   node -e "const c=require('crypto');const s=c.randomBytes(32).toString('base64url');console.log('EMAIL_WORKER_SECRET='+s);console.log('hash for SQL: '+c.createHash('sha256').update(s).digest('hex'))"
   ```
   It prints two lines. Save the secret (43 characters after `EMAIL_WORKER_SECRET=`) in the password manager as "House Manager email worker secret". The hash (64 characters) is not secret; it is only for step 3.
3. **Hash into the database** (after the F9 migration), in the SQL Editor, with the hash from step 2 in place of `<hash>`:
   ```sql
   insert into private.email_worker (secret_hash)
   values (decode('<hash>', 'hex'))
   on conflict (id) do update set secret_hash = excluded.secret_hash, updated_at = now()
   returning updated_at;
   ```
   The database keeps only the hash, so the secret itself never goes into the SQL Editor's history.
4. **Vercel**, team `sifat14`, project `house-manager`, **Settings**, **Environment Variables**, **Create New**, three times, like 8.7 step 2:
   - `SMTP_USER`: type **Config**, value `housemanagerbd@gmail.com`.
   - `SMTP_PASSWORD`: type **Secret**, the app password from step 1.
   - `EMAIL_WORKER_SECRET`: type **Secret**, the secret from step 2.
   - Environments for each: **Production** and **Preview**. Never with `NEXT_PUBLIC_` in front.
5. **Redeploy the preview** you test, as in 8.7 step 3.
6. **Laptops** (optional): add the three lines to `.env.local` and restart `npm run dev`. Teammates without them see notifications in the app but send no email, which is fine for most work.

**Check:** do something that notifies another test account (for example shortlist a request), wait a few seconds, then run in the SQL Editor:
```sql
select status, last_error, count(*) from public.notification_emails group by 1, 2 order by 1;
```
- `sent`: delivered to Gmail. If the email is not in the inbox, look in Spam once and mark it "Not spam".
- `failed` with `EAUTH`: the app password is wrong (step 1 and 4). The emails are tried again after 5 minutes, at most 3 times, with the next action on the site.
- `skipped` with `stale`: older than 24 hours when the server first saw them (normal for notifications made before the settings were added). `turned_off`: the member turned emails off. `no_email`: the account has no confirmed address.

Good to know:
- A normal Gmail account sends about 500 emails a day, far more than the course needs. With a domain later, switch to Resend or Brevo by changing only the variables above (6.2).
- Production and every preview use the same dev database, so any deployment with these settings sends whatever is waiting, and its links point to that deployment (a preview links to its own branch address, production to `NEXT_PUBLIC_SITE_URL`).
- If the worker secret leaks, make a new one (steps 2 to 5). The old one stops working as soon as the new hash is saved.

### 8.9 Scheduled job (F10)
Some things happen without anyone clicking: an ad expires 30 days after it went live (with a reminder 3 days before), an offer expires after 48 hours, a request with no step and no message for 14 days closes, and read notifications older than 90 days are deleted. Since F11 it also reminds both sides 3 hours before a booked visit and deletes old visit times; the F11 migration changes the function, so nothing here needs to be set up again. One database function does all of it, `private.run_scheduled_jobs()`. **Supabase Cron** (the `pg_cron` extension, on the free plan) runs it every 10 minutes. Vercel's own cron cannot: on the Hobby plan it runs at most once a day.

The job's notifications also need emails, and the database cannot send email. So at the end of each run, if emails are waiting, the database calls the live site (`/api/cron/emails`) through the `pg_net` extension, with a **cron secret**. The site checks the secret and sends the waiting emails as in 8.8. A leaked cron secret only lets someone ask the site to send emails that are already waiting.

Until this is set up, everything still works: offers, ads and requests are shown with the right status on every page, and admins can run the job by hand (**Admin**, **Overview**, **Scheduled jobs**, **Run now**). Only the automatic runs are missing.

Turn the schedule on (the `cron.schedule` line in step 4) only when nobody is testing the job on dev with **Run now** (F10.md sections 7 and 8): a scheduled run would do that work first, and **Run now** would show 0.

1. **Cron secret.** On any laptop with Node:
   ```
   node -e "console.log('CRON_SECRET='+require('crypto').randomBytes(32).toString('base64url'))"
   ```
   Save the secret (43 characters after `CRON_SECRET=`) in the password manager as "House Manager cron secret".
2. **Vercel**, team `sifat14`, project `house-manager`, **Settings**, **Environment Variables** (https://vercel.com/sifat14/house-manager/settings/environment-variables), **Create New**: name `CRON_SECRET`, type **Secret**, the secret from step 1, environments **Production** and **Preview**. Then redeploy production (and the preview you test), as in 8.7 step 3.
3. **Supabase**, project `house-manager-dev`:
   - **Integrations**, **Cron**: enable it (this installs `pg_cron`).
   - **Database**, **Extensions**: search `pg_net` and turn it on.
4. **SQL Editor** (after the F10 migration), with the secret from step 1 in place of `<cron secret>`:
   ```sql
   select vault.create_secret('https://house-manager-rho-eight.vercel.app', 'house_manager_site_url');
   select vault.create_secret('<cron secret>', 'house_manager_cron_secret');
   select cron.schedule('house-manager-jobs', '*/10 * * * *', 'select private.run_scheduled_jobs()');
   ```
   Vault keeps the two values encrypted. The site address is production, because production runs main; the job's emails link there. Running `cron.schedule` again with the same name only replaces the job.

Done for `house-manager-dev` on 2026-11-25 (`CRON_SECRET` on Vercel Production and Preview, Cron every 10 minutes).

**Check** (after 10 minutes):
```sql
select status, return_message, start_time
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'house-manager-jobs')
order by start_time desc limit 5;
```
- `succeeded`, with `1 row` as the message: the job runs. Cron keeps only that, not the job's numbers; an admin's **Run now** shows the numbers of its own run.
- To see the calls to the site (only made when emails were waiting): `select status_code, content, created from net._http_response order by created desc limit 5;`. `200`: sent. `401`: the cron secret on Vercel and in Vault differ. `404`: production does not have F10 yet (normal before the F10 pull request is merged).

Good to know:
- Stop the job: `select cron.unschedule('house-manager-jobs');`. Start it again with the `cron.schedule` line above.
- Change a value later: `select vault.update_secret((select id from vault.secrets where name = 'house_manager_cron_secret'), '<new secret>');` (and the same new value on Vercel).
- The first run after the F10 migration expires the ads that are past their 30 days. The migration gave every live ad at least 7 more days, so each poster gets the 3 day reminder first.
- The demo project needs steps 3 and 4 too (with its own site address if it uses another Vercel project).
- Since H4 the job also reminds tenants on their rent due day, but only when a switch is on. Turn it on once H4 is merged (the H4 migration leaves it off, because a site without H4 cannot show the reminders): `update private.app_switches set enabled = true where name = 'rent_due_reminders' returning *;` Turn it off the same way with `false`. An admin's **Run now** then shows "... rent reminders".

### 8.10 Keep-alive and Google Search Console (F12)
**Keep-alive.** Supabase pauses a free project after about a week with too little database activity, and a paused project takes the site down until someone restores it in the dashboard. Supabase Cron (8.9) runs inside the database, so it may not count, and it stops when the project pauses. The workflow `.github/workflows/keep-alive.yml` runs on GitHub on Monday and Thursday at 09:17 Dhaka time: it opens the live search page (which reads the database) and asks each Supabase project it has secrets for for one public row.

1. GitHub, `house-manager-bd/house-manager`, **Settings**, **Secrets and variables**, **Actions**, **New repository secret**, twice:
   - `SUPABASE_DEV_URL`: the dev project's URL (Supabase, **Project Settings**, **Data API**), for example `https://<ref>.supabase.co`.
   - `SUPABASE_DEV_PUBLISHABLE_KEY`: the dev project's publishable key (**Project Settings**, **API Keys**). It is the same public key the site sends to every browser, so it can only read what a visitor can read.
   - When the demo project exists: `SUPABASE_DEMO_URL` and `SUPABASE_DEMO_PUBLISHABLE_KEY` the same way. Without them, the demo is skipped.
2. **Actions**, **Keep Supabase awake**, **Run workflow**. After a few seconds a green tick; the log shows "Live site /bn/ads answered 200" and "DEV: Supabase answered 200".
3. If the live site moves to another address, add a repository **variable** (same page, **Variables** tab) `SITE_URL` with the new address.

Good to know: GitHub turns off scheduled workflows in a public repository after 60 days without any commit. Before a long break (after the course), push a small change or re-enable the workflow under **Actions**. A red run sends an email to whoever last changed the workflow file.

**Google Search Console** (once, after the F12 merge, with the project Gmail):
1. https://search.google.com/search-console, **Add property**, **URL prefix**: `https://house-manager-rho-eight.vercel.app/`.
2. Verification method **HTML tag**. Copy only the `content` value (a long code) from the tag Google shows.
3. Vercel, project `house-manager`, **Settings**, **Environment Variables**, **Create New**: `GOOGLE_SITE_VERIFICATION`, type **Config**, the code from step 2, environment **Production** only. Redeploy production (**Deployments**, the latest production deployment, **Redeploy**).
4. Back in Search Console: **Verify**. Then **Sitemaps**, enter `sitemap.xml`, **Submit**.
5. The `vercel.app` address belongs to Vercel, so the Domain method is not possible; with your own domain later, add that as a Domain property.

### 8.11 End-to-end tests on a laptop (F12)
The Playwright tests in `e2e/` drive Chrome against a site that is already running. They never start a server.
1. Once: `npm install`, then `npx playwright install chromium` (about 150 MB). On Windows, run it in PowerShell from the repo folder.
2. Public pages (read-only): `$env:E2E_BASE_URL="<site address>"; npm run test:e2e:public`. Without `E2E_BASE_URL` the tests use `http://localhost:3000` (`npm run dev` in another window).
3. The request-to-tenancy flow writes data as the test accounts N, M1 and ADM: also set `$env:E2E_PASSWORD="<their password>"` (or `E2E_LANDLORD_PASSWORD`, `E2E_SEEKER_PASSWORD`, `E2E_ADMIN_PASSWORD`), run `npm run test:e2e`, and clean up afterwards with the query in `docs/testing/F12.md` section 8. Passwords only go into the terminal, never into a file in the repo.
4. A failed run leaves `e2e-report/index.html` (open it in a browser) with a screenshot and a step-by-step trace. Both output folders are in `.gitignore`.
5. `E2E_CHROMIUM_PATH` can point to an installed Chrome instead of step 1's download.

---

## Final checklist

- [ ] Project Gmail created, 2-Step Verification on
- [ ] Old Flutter repo renamed to `house-manager-flutter`
- [ ] GitHub organization created, 4 teammates joined
- [ ] Public `house-manager` repo with README, Node .gitignore, branch ruleset
- [ ] `docs/PROJECT_PLAN.md` and `docs/SETUP.md` committed
- [ ] Everyone: Node 24, Git (with GitHub email), VS Code, repo cloned
- [ ] Supabase: `house-manager-dev` and `house-manager-demo` in Singapore, passwords saved
- [ ] Supabase: project refs, URLs and publishable keys noted
- [ ] Supabase: Site URL and redirect URLs set
- [ ] Vercel account with access to the repo
- [ ] Google: consent screen, 5 test users, web client, secret saved
- [ ] Google provider enabled in both Supabase projects
- [ ] Gmail app password created, custom SMTP set in both projects, test invite received
- [ ] Dev URL and publishable key shared with the team
- [ ] F1 migration run on dev, Vercel project imported, addresses allowed in Supabase and Google (section 8)

When every box is ticked, start a new chat in the project with "Build F1".
