# PHNX Membership — Setup Guide (no command line needed)

This covers step 3 of the build plan: account creation + login, as a real clickable page, not just a plan. Login now has two paths — a WhatsApp code (first time, or if a PIN is forgotten) and a fast PIN login for returning customers — plus a "stay logged in" session so most visits need neither.

## What's in this folder

- `index.html` — the sign-in page a customer would see
- `api/login-start.js` — the first step after entering a phone number; decides whether to ask for a PIN or send a WhatsApp code
- `api/send-otp.js` — sends a 6-digit code over WhatsApp (also used by the "use code instead" link)
- `api/verify-otp.js` — checks the code, creates the account on first login, and starts a stay-logged-in session
- `api/set-pin.js` — lets a signed-in customer set their PIN
- `api/login-pin.js` — fast returning-customer login with a PIN (locks out for 15 minutes after 5 wrong tries)
- `api/check-session.js` — checked automatically when the page loads, so a recognised device skips straight to the account
- `api/logout.js` — clears the stay-logged-in session on this device
- `lib/` — shared helpers (storage, WhatsApp sending, PIN hashing, sessions/cookies)
- `test/` — only used for testing before deployment; not needed once this is live on Vercel

## Getting this live (same pattern as the PHNX Grill ordering site)

1. Create a new GitHub repository (e.g. `phnx-membership`) — go to github.com, "New repository," then use "uploading an existing file" to drag in everything from this folder, the same way as before.
2. Go to vercel.com → "Add New… → Project" → import that new GitHub repo.
3. It's fine if you stop here for now — it'll work right away in "mock mode" (see below) without anything else set up, which is enough to click through and test.

### Already have this repo set up and just got an updated zip?

Go to your `phnx-membership` repository on github.com, use "Add file" → "Upload files" again, and drag in everything from this folder. GitHub will ask to confirm replacing the files that already exist (that's expected — it's how you pick up the new `index.html` and the new files under `api/` and `lib/`) and will add the new ones alongside. Commit, and Vercel will redeploy automatically within a minute or so.

## Turning on real WhatsApp sending (Meta test number)

Add two Environment Variables in Vercel (Project → Settings → Environment Variables):

- `WHATSAPP_TOKEN` — your Meta test number's access token
- `WHATSAPP_PHONE_NUMBER_ID` — that test number's Phone Number ID

Both come from the same Meta for Developers dashboard already used for the ordering bot's WhatsApp test number. Until these are set, the app still works end-to-end — it just logs the code instead of texting it, which is useful for your own testing without spending WhatsApp sends.

**One thing to flag for later:** once this moves off the test number onto Phoenix Star's real verified number, OTP codes need an approved WhatsApp message *template* (a separate, usually quicker approval than the general renewal-reminder template already in that queue) — the test number can send plain text to a few registered test recipients without one, but the real number can't.

## Turning on real storage

Right now, accounts live in memory and reset whenever the server restarts — fine for testing, not for real customers.

Vercel retired their own "KV" product in favor of marketplace database providers — the direct replacement is **Upstash**:

1. In your Vercel project, open the **Storage** tab → **Create Database**.
2. Under "Marketplace Database Providers," choose **Upstash → Upstash for Redis**, then **Continue**.
3. Pick the **Pay As You Go** plan (fractions of a cent per month at this scale) and a region close to your customers if one's offered.
4. Connect it to this project. It adds `KV_REST_API_URL`, `KV_REST_API_TOKEN`, and `KV_REST_API_READ_ONLY_TOKEN` automatically — these are exactly the names the code already looks for, nothing to copy or paste yourself.
5. If it doesn't redeploy on its own within a minute, go to **Deployments**, find the latest one, and use the "..." menu to **Redeploy** so the new environment variables take effect.

## Testing it

Once deployed, your Vercel URL (something like `phnx-membership.vercel.app`) *is* the login page. Enter a phone number, and you'll either get a real WhatsApp message (once the above is set up) or see the code in Vercel's function logs (Project → Logs) if WhatsApp isn't wired up yet.

To test locally before even touching GitHub: run `node test/dev-server.js`, then open `http://localhost:3000` in a browser.

## What's NOT built yet

- The staff till tool (look up a customer, redeem a perk, confirm a payment) — step 6
- The actual membership subscribe/pay flow — this step only covers creating the account and logging in, not paying the $11.99
- The automatic renewal reminder job — step 7, and it depends on the WhatsApp template above being approved
- Face ID / fingerprint login (raised as a future "WeChat Pay style" option) — this would layer on top of the PIN/session system just built, using a web standard (WebAuthn) that works in a browser or PWA, not just a native app; not started yet
