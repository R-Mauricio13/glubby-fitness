# Setting up accounts (Supabase)

Steps 1–3 are done (2026-12-10) and accounts are on. Left to do: Google (step 4).
Steps 1–3 take about 10 minutes and are enough for email sign-in. Step 4 adds Google.

## 1. Create the project
1. Sign up at https://supabase.com/dashboard and choose **New project**.
2. Name: `glubby-fitness`. Region: **Canada (Central)**, the closest to Toronto. It can't be changed later.
3. Let it generate a database password and keep it in your password manager. The app never needs it; don't share it.

## 2. Create the tables
Open **SQL Editor**, paste all of `supabase/migrations/0001_accounts_and_sync.sql`, and press **Run** once.
It should end with "Success. No rows returned".

## 3. Settings, then send Claude two values
1. **Authentication → Sign In / Providers → Email**: turn **Confirm email** off (beta only) and set the minimum password length to 8. Save.
2. **Authentication → URL Configuration → Redirect URLs**: add `glubby://auth` and `exp://**` (the second is for Expo Go; remove it before a public launch).
3. Send Claude the **Project URL** (`https://….supabase.co`) and the **Publishable key** (`sb_publishable_…`), from **Project Settings → API Keys**.
   Both are meant to be public. **Never send or commit the secret key** (`sb_secret_…`) or the database password.

They go in `.env`, which is committed so GitHub's APK builds have them too:
```
EXPO_PUBLIC_SUPABASE_URL=https://….supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
```

## Update: follows, feed and kudos (done 2026-12-10)
Open **SQL Editor**, paste all of `supabase/migrations/0002_follows_feed_kudos.sql`, and press **Run** once. Nothing already stored is changed.

## Update: profile photo and bio (done 2026-12-10)
Open **SQL Editor**, paste all of `supabase/migrations/0003_profile_photo_and_bio.sql`, and press **Run** once. It also creates the storage folder for photos.

## Update: friends' lifts and weigh-in sharing (done 2026-12-10)
Open **SQL Editor**, paste all of `supabase/migrations/0004_friends_lifts_and_weighins.sql`, and press **Run** once. Nobody's weigh-ins are shared until they switch it on.

## Update: comments, reports and activity (file run 2026-12-10; step 2 not confirmed)
1. Open **SQL Editor**, paste all of `supabase/migrations/0005_comments_reports_activity.sql`, and press **Run** once.
2. Make yourself the admin who reviews reports. Run this with your own username: `update public.profiles set admin = true where handle = 'your_username';`

## Update: photo on posts (done 2026-12-11)
Open **SQL Editor**, paste all of `supabase/migrations/0006_post_photos.sql`, and press **Run** once. It also creates a private storage folder for the photos.

## Update: swap lists and notes for today (done)
Open **SQL Editor**, paste all of `supabase/migrations/0007_swaps_and_session_notes.sql`, and press **Run** once. Until then, swap lists and
workout notes stay on the phone that made them.

## Update: profile link and public overview (done)
1. Open **SQL Editor**, paste all of `supabase/migrations/0008_public_profile.sql`, and press **Run** once. Nothing becomes public: every switch starts off.
2. Switch on the web page once: on GitHub, the repo's **Settings → Pages → Build and deployment**: Source **Deploy from a branch**, branch **gh-pages**, folder **/ (root)**, Save.
   After a minute or two `https://r-mauricio13.github.io/glubby-fitness/?u=<your username>` shows your page. To change the page later: `node scripts/build-site.mjs --publish`.

## Update: search without an account (done 2026-12-20)
Open **SQL Editor**, paste all of `supabase/migrations/0009_search_signed_out.sql`, and press **Run** once. Then anyone can search usernames
(the profile page and the app signed out): they see usernames, photos and "Private account", nothing more. Until then, search needs an account.

## Update: copying programs
Open **SQL Editor**, paste all of `supabase/migrations/0010_copy_programs.sql`, and press **Run** once. Then Profile → Public profile lets people
tick which programs show, and others can copy them. Until then, profiles show the active program as before, without copying.

## Update: programs for followers
Open **SQL Editor**, paste all of `supabase/migrations/0011_programs_for_followers.sql`, and press **Run** once. Then Profile → Public profile → Programs
asks who sees them: Followers or Anyone. Until then, shared programs show to anyone.

## Update: machines
Open **SQL Editor**, paste all of `supabase/migrations/0012_machines.sql`, and press **Run** once, **before** anyone signed in uses a version with
machines: until then the server drops machines and the machine on each workout when a phone sends them, and doesn't ask for them again.
Then machines sync, posts say "Leg press · Cybex", and friends' lifts are per machine.

## Update: units
After 0012, paste all of `supabase/migrations/0013_units.sql` and press **Run** once, before anyone uses a version with units per kind (0.6.0).
Every set and weigh-in gets its owner's unit; what others see stays in the owner's lifting unit, converted on their phone. RJ ran both on 2027-01-01.

## Update: saved workouts
Paste all of `supabase/migrations/0014_saved_workouts.sql` and press **Run** once (one new column, nothing else changes). Saved workouts sync
without it too; until it runs, the server drops where a copied one came from ("From @name"), which nothing sets yet.

## Update: cardio
After 0013, paste all of `supabase/migrations/0015_cardio.sql` and press **Run** once, **before** anyone signed in uses 0.7.0 (APK or web app).
Until then the server drops cardio numbers and cardio field settings when a phone sends them (the phone keeps its own), and posts show no cardio.
It doesn't need 0014; either can go first. Older apps (0.6.0) keep working: they see cardio as empty sets and leave its numbers alone when they edit.

## 4. Google sign-in
1. In https://console.cloud.google.com create a project, then open **Google Auth Platform** and fill in the app name and your email. Audience: **External**.
2. **Clients → Create client → Web application**. Under **Authorized redirect URIs** add `https://<your project>.supabase.co/auth/v1/callback`
   (Supabase shows the exact address on its Google provider page).
3. In Supabase, **Authentication → Sign In / Providers → Google**: turn it on and paste the Client ID and Client Secret there. The secret goes only there.
4. While the Google app is in "Testing", only people listed under **Audience → Test users** can use it. Publish it to let everyone in.

## Good to know
- **Password reset emails only reach you for now.** Supabase's built-in email sends about 2 messages an hour, and only to members of your
  Supabase team. Before friends rely on it, connect an email service (Authentication → Emails → Set up SMTP). The standard message works as
  it is: its link opens the app, on the phone that asked.
- **The free plan pauses** after about a week without activity. Syncing then stops until you restore it in the dashboard; nothing on the phones is lost.
- Later database changes are new files in `supabase/migrations/`, run the same way, in order.
