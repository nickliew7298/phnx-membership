# PHNX Membership — Setup Guide (no command line needed)

This covers step 3 of the build plan: account creation + WhatsApp OTP login, as a real clickable page, not just a plan.

## What's in this folder

- `index.html` — the sign-in page a customer would see
- `api/send-otp.js` — sends a 6-digit code over WhatsApp
- `api/verify-otp.js` — checks the code and creates the account (per the data model from step 2)
- `lib/` — shared helpers (storage + WhatsApp sending)
- `test/` — only used for testing before deployment; not needed once this is live on Vercel

## Getting this live (same pattern as the PHNX Grill ordering site)

1. Create a new GitHub repository (e.g. `phnx-membership`) — go to github.com, "New repository," then use "uploading an existing file" to drag in everything from this folder, the same way as before.
2. Go to vercel.com → "Add New… → Project" → import that new GitHub repo.
3. It's fine if you stop here for now — it'll work right away in "mock mode" (see below) without anything else set up, which is enough to click through and test.

## Turning on real WhatsApp sending (Meta test number)

Add two Environment Variables in Vercel (Project → Settings → Environment Variables):

- `WHATSAPP_TOKEN` — your Meta test number's access token
- `WHATSAPP_PHONE_NUMBER_ID` — that test number's Phone Number ID

Both come from the same Meta for Developers dashboard already used for the ordering bot's WhatsApp test number. Until these are set, the app still works end-to-end — it just logs the code instead of texting it, which is useful for your own testing without spending WhatsApp sends.

**One thing to flag for later:** once this moves off the test number onto Phoenix Star's real verified number, OTP codes need an approved WhatsApp message *template* (a separate, usually quicker approval than the general renewal-reminder template already in that queue) — the test number can send plain text to a few registered test recipients without one, but the real number can't.

## Turning on real storage (Vercel KV)

Right now, accounts live in memory and reset whenever the server restarts — fine for testing, not for real customers.

1. In your Vercel project, open the **Storage** tab → **Create Database** → **KV**.
2. Connect it to this project. Vercel adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables automatically — nothing to copy or paste yourself.
3. Vercel redeploys automatically once storage is connected.

## Testing it

Once deployed, your Vercel URL (something like `phnx-membership.vercel.app`) *is* the login page. Enter a phone number, and you'll either get a real WhatsApp message (once the above is set up) or see the code in Vercel's function logs (Project → Logs) if WhatsApp isn't wired up yet.

To test locally before even touching GitHub: run `node test/dev-server.js`, then open `http://localhost:3000` in a browser.

## What's NOT built yet

- The staff till tool (look up a customer, redeem a perk, confirm a payment) — step 6
- The actual membership subscribe/pay flow — this step only covers creating the account and logging in, not paying the $11.99
- The automatic renewal reminder job — step 7, and it depends on the WhatsApp template above being approved
