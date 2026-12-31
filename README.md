# Morocco Running Radar

Installable iPhone web app: race radar, calendar, medal collection, race history and Fenn, a pixel fennec companion.

## What works when

| Feature | Needs |
|---|---|
| Races, search, filters, map, calendar, favorites, results, photos, achievements, Fenn, manual import, "Add to Calendar" reminders | Only hosting (step 1) |
| Sync between devices | Supabase (step 2) |
| Automatic discovery and change detection | Supabase + GitHub Actions (steps 2, 3) |
| Email | + Resend (step 4) |
| iPhone push | + VAPID keys (step 5) |

Nothing is deployed or sending yet. You switch each part on below. All services used have free tiers (check their current limits when you sign up).

## Run locally (optional)
Node 22: `npm install`, `npm run dev`. Tests: `npm test`. Build: `npm run build`.

## 1. Put it online

**Quickest:** unzip `running-radar-site.zip` on a computer, open https://app.netlify.com/drop and drag the folder in. Sign up to keep the site. This has no sync, email, push or discovery.

**Full setup (GitHub Pages):**
1. Create a GitHub account and a new repository (public: Pages is free for public repositories; no secrets or personal race data live in it).
2. Upload this whole folder with GitHub Desktop (the hidden `.github` folder must be included). Branch: `main`.
3. Repository → Settings → Pages → Source: **GitHub Actions**.
4. Actions tab → "Deploy app" → Run workflow. The URL appears when it finishes (`https://USER.github.io/REPO/`).

## 2. Supabase (database, sign-in)
1. Create a free project at supabase.com.
2. SQL Editor → paste all of `supabase/schema.sql` → Run.
3. Authentication → Users → **Add user**: your email and a password, with "Auto confirm" on.
4. Authentication → Sign In / Providers → turn **off** new user sign-ups. Only you can use the server.
5. Project Settings → API keys: copy the Project URL, the `anon`/publishable key and the `service_role`/secret key.

## 3. GitHub settings
Repository → Settings → Secrets and variables → Actions.

**Variables** (public values):
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- `VITE_VAPID_PUBLIC_KEY` (step 5)
- `APP_URL` (your Pages address)

**Secrets** (never put these in code):
- `SUPABASE_SERVICE_ROLE_KEY`
- `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:your-email`)
- `RESEND_API_KEY`, `NOTIFY_EMAIL`

Then run "Deploy app" again, open the app and sign in under Settings → Account. That first sign-in creates the profile the notification job reads.

## 4. Email
1. Sign up at resend.com **with the Gmail address you want alerts on** (younessmahir13@gmail.com). Without your own domain, Resend's test sender only delivers to the account owner's address.
2. API Keys → create one → save it as the `RESEND_API_KEY` secret.
3. Set the `NOTIFY_EMAIL` secret to that address (or type it in the app's Settings).
4. Actions → **Radar** → Run workflow with "Send a test notification only" ticked. Check the inbox and spam. In Gmail, mark it "Not spam".

## 5. iPhone push (iOS 16.4 or later)
1. On a computer: `npx web-push generate-vapid-keys`. Save the public key as variable `VITE_VAPID_PUBLIC_KEY`, the private key as secret `VAPID_PRIVATE_KEY`.
2. Run "Deploy app" again.
3. Install the app (step 6), open it **from the Home Screen icon**, sign in, then Settings → **Enable iPhone notifications** → Allow.
4. Run Radar with the test box ticked.

## 6. Install on iPhone 15 Pro Max
Open your address in **Safari** → Share → **Add to Home Screen** → Add.
The Home Screen app keeps its own storage, separate from Safari, so install first and then start adding favorites.

## How the radar works, and its limits
The `Radar` workflow runs at 08:00 and 17:00 Casablanca time (GitHub may start it late).
- It re-reads the source pages of upcoming races and flags new dates or prices, "sold out", "cancelled", "registration open" and medal mentions. It does **not** overwrite a date or price: the race is marked "Needs verification" for you to check.
- It scans the listing pages in `scripts/sources.json` for new races. Finds are always marked unverified.
- It obeys robots.txt and waits 2 seconds between requests.
- Pages drawn by JavaScript, social media and some sites will yield nothing. **The parsers have not been run against the live sites**, so read the first run's log (links found per source) and adjust `sources.json`. Use "＋ Import" for anything it misses.
- Summer-style clock changes are not applied: Morocco has been on GMT since 20 September 2026.

To correct a race: Supabase → Table Editor → `events` → edit the `data` JSON.
The starting data is in `src/data/events.json`.

## Reminders and spam control
Favorites get the deadline reminders you tick (30/14/7/3/1 days) and event reminders (30/7/1). Other relevant races only get a 3-day deadline warning. Each reminder is sent once per channel; several alerts in one run are bundled.

## Privacy
Row-level security limits your rows to your account. Photos never leave the phone. Back up with Settings → Export backup.

## Troubleshooting
| Problem | Fix |
|---|---|
| No "Enable notifications" button | Open from the Home Screen icon; check the VAPID variable and redeploy. |
| Push test says 0 devices | Sign in, then enable notifications again on the phone. |
| No email | Check the Radar log. A 403 from Resend means the recipient differs from your Resend account email. |
| "Could not reach the server" | Supabase project paused or wrong URL/key. |
| Scheduled runs stopped | GitHub disables schedules in quiet public repos after 60 days: Actions → Radar → Enable. |
| Old version after an update | Close the app fully and reopen twice. |
| Pages deploy fails at tests | Open the log; the failing test names the problem. |

## Browser test
`npm run build`, `npm run preview`, then in another terminal `python3 tests/e2e.py` (needs `pip install playwright` and `playwright install chromium`). It assumes a date of 31 December 2026.
