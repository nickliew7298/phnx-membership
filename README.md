# PHNX Membership — Setup Guide (no command line needed)

This covers step 3 (customer account creation + login), step 4 (the wallet ledger), step 5 (membership sign-up/renewal), and the staff/admin login side of step 6, as real clickable pages, not just a plan.

Customer login has two paths — a WhatsApp code (first time, or if a PIN is forgotten) and a fast PIN login for returning customers — plus a "stay logged in" session so most visits need neither. Staff and admin have their own completely separate login at `/staff.html`, used to look up a customer and top up their wallet.

## What's in this folder

**Customer-facing**
- `index.html` — the sign-in page a customer would see
- `api/login-start.js` — the first step after entering a phone number; decides whether to ask for a PIN or send a WhatsApp code
- `api/send-otp.js` — sends a 6-digit code over WhatsApp (also used by the "use code instead" link)
- `api/verify-otp.js` — checks the code, creates the account on first login, and starts a stay-logged-in session
- `api/set-pin.js` — lets a signed-in customer set their PIN
- `api/login-pin.js` — fast returning-customer login with a PIN (locks out for 15 minutes after 5 wrong tries)
- `api/check-session.js` — checked automatically when the page loads, so a recognised device skips straight to the account
- `api/logout.js` — clears the stay-logged-in session on this device

**Staff / admin (the till side)**
- `admin-setup.html` — one-time page to create THE admin account (you); works once, then refuses forever
- `staff.html` — everyday staff/admin login + dashboard, now organised into tabs:
  - **Overview** (admin only) — stat tiles (total customers, total wallet balance across every customer, active members, active/total staff), a today-by-branch table, and a recent system-wide activity feed
  - **Customer accounts** (everyone) — look up a customer, process a top-up, deduct credit to correct a mistake (e.g. a wrong amount or the wrong customer), confirm a membership payment, or redeem the weekly gelato perk; this is the only thing a branch-scoped staff member sees
  - **Staff accounts** (admin only) — add/deactivate/reactivate staff accounts

  Every page in this folder (`index.html`, `admin-setup.html`, `staff.html`) is now restyled to match phnxgrill.com's actual visual identity rather than a generic look: the same two fonts (League Spartan for headings/numbers, Montserrat for body/labels), the same cream/beige colour tokens, the real `phnxgrill` wordmark at the top of each page (embedded directly in the HTML as image data, so there's no separate logo file to keep track of or forget to upload), pill-shaped buttons, and soft elevated card shadows.
- `api/staff/[action].js` — one function handling every `/api/staff/...` URL (login, logout, check-session, bootstrap-admin, create-staff, list-staff, set-staff-active, **overview**); the actual logic for each lives in `lib/staffHandlers/`
- `api/wallet/[action].js` — same idea for `/api/wallet/lookup`, `/api/wallet/topup`, `/api/wallet/deduct`, `/api/wallet/confirm-membership`, and `/api/wallet/redeem-gelato`; logic lives in `lib/walletHandlers/`

> **Why one file per group instead of one per action:** Vercel's free Hobby plan caps a deployment at 12 serverless functions total. Each file under `api/` counts as one, so spelling out every staff/wallet action as its own file would have pushed well past that. The `[action].js` files route by the URL's last segment instead (Vercel's standard dynamic-route pattern), so all the same URLs the pages already call still work, just without using up a function slot each. Worth keeping in mind for future additions: put new logic in `lib/`, and add it to the existing `[action].js` dispatcher rather than a new file directly under `api/`.

- `lib/` — shared helpers (storage, WhatsApp sending, PIN hashing, sessions/cookies, bonus tiers, branches, membership status/renewal math, the weekly gelato perk's reset math, a system-wide activity log, a customer index, and the staff/wallet handler logic itself under `lib/staffHandlers/` and `lib/walletHandlers/`)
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

## Setting up your admin account (one-time)

1. In Vercel, add an Environment Variable: `ADMIN_BOOTSTRAP_SECRET` — any password-like string you make up, just for this one-time setup (not used anywhere else).
2. Visit `your-site.vercel.app/admin-setup.html`, enter that same secret, pick a username and a 4–6 digit PIN, and submit.
3. That's it — you now have the one admin account. This page checks itself and refuses to run again once an admin exists, so it's safe to leave the URL sitting there.
4. Sign in at `your-site.vercel.app/staff.html` with that username/PIN. From there, use the "Staff accounts" panel to add one account per employee, each scoped to a branch (PHNXGrill Gadong or UBD PHNXStar, the two currently open) — and to deactivate/reactivate anyone later, no code changes needed.

## How the top-up bonus works

Bigger top-ups get a bigger bonus, set in tiers (adjustable any time by editing `lib/bonusTiers.js`, no other changes needed):

| Top-up amount | Bonus |
| --- | --- |
| Under $20 | none |
| $20–$49.99 | +5% |
| $50–$99.99 | +10% |
| $100+ | +15% |

A top-up is logged as two transactions (the base amount and the bonus, per the data model), tagged with whichever branch the staff member is scoped to — or, for the admin account (which isn't tied to one branch), whichever branch they pick at the time.

## Correcting a mistake: deducting credit

Right below the top-up button on the Customer accounts tab is a **Deduct credit** section — for when a staff member tops up the wrong amount, the wrong customer, or by accident twice. Enter the amount to take back out, optionally jot down why (shows up in the activity feed and the customer's transaction history for an audit trail), and it's logged as a single negative transaction. It won't let the balance go below $0 — if someone tries to deduct more than the customer actually has, it's refused with a clear error instead of going negative.

This is a manual correction tool only; it doesn't know anything about purchases or receipts (that's the separate, not-yet-built till feature below).

## How membership works

The **Membership ($11.99/month)** section sits above the top-up box on the Customer accounts tab. Right now this is cash-only, staff-confirmed: a customer pays $11.99 at the till, staff hits **Confirm membership payment**, and that's it — no separate payment form, no typing in an amount, since the fee is fixed. The button relabels itself based on the customer's current status so it's always obvious what you're doing:

- **Not a member** → "Confirm membership payment" — starts a brand-new membership, active for one month from right now.
- **Active** → "Confirm renewal payment" — only needed if they're renewing early; otherwise just let it ride until it's actually due.
- **Grace period** (payment was due, within the one-week grace window) → "Confirm renewal payment" — brings them back to fully active for another month.
- **Lapsed** (past the grace window) → "Confirm membership payment (rejoin)" — per the original decision, this starts a clean new month with no back-dating or retroactive linking to their old membership.

Active vs. grace vs. lapsed isn't flipped by a background job — it's worked out fresh from the stored renewal date every time the account is looked up, so the status is always accurate even if nobody's touched that account in weeks.

Membership is a pure perk subscription, separate from wallet credit — confirming a payment never touches the customer's wallet balance, and doesn't show up in their wallet transaction history (it logs separately, in the system-wide activity feed instead, tagged with which staff member confirmed it and which branch).

## Redeeming the weekly gelato perk

Right below Membership on the Customer accounts tab is **Weekly gelato perk** — one small gelato cup, no upsize, once a week, for anyone currently active or in their grace period. Staff hits **Redeem this week's cup** once the customer's actually getting it; it's refused for anyone who isn't currently a member, and it's refused a second time in the same week once it's already been used — both with a plain-language explanation instead of a silent failure.

"This week" resets Monday at midnight, Brunei time — same as everything else date-related in this system, no daylight saving to worry about. Like membership status, it's not flipped by a background job: whether this week's cup has been used is worked out fresh every time the account is looked up, so it's always correct even if a customer hasn't been in for a month.

Still to come: the automatic WhatsApp renewal reminder (step 7, pending template approval) — see below.

## The admin Overview tab

Signing in as the admin now opens on an **Overview** tab instead of straight to customer lookup — a single screen meant to answer "what do I need to know about the whole system right now":

- **Total customers** — every phone number that's ever signed in
- **Wallet balance (all customers)** — the total cash sitting in every customer's wallet, system-wide
- **Active members** — counts anyone currently active or in their grace period (lapsed members don't count); updates the moment a membership payment is confirmed
- **Active staff** — active accounts out of the total ever created
- **Today by branch** — top-ups, amount credited, and bonus given per branch, for the current day in Brunei time
- **Recent activity** — a plain-language feed of what's happened lately across every branch: top-ups, new sign-ups, and staff accounts being created, deactivated, or reactivated

Two things worth knowing about how this is built, in case the shop ever gets a lot bigger:
- The wallet-balance total adds up every customer's record on each request. Fine at the scale of one shop's customer base; if that list ever grows into the thousands, this is the first thing to swap for a running total.
- "Today by branch" and "Recent activity" both read from a capped recent-activity log (the last 500 events), not the full history forever — it's a quick glance, not a historical reporting tool.

## Testing it

Once deployed, your Vercel URL (something like `phnx-membership.vercel.app`) *is* the customer login page, and `/staff.html` is the staff/admin one. Enter a phone number on the main page, and you'll either get a real WhatsApp message (once the above is set up) or see the code in Vercel's function logs (Project → Logs) if WhatsApp isn't wired up yet.

To test locally before even touching GitHub: run `node test/dev-server.js`, then open `http://localhost:3000` (customer) or `http://localhost:3000/staff.html` in a browser. For the admin setup page locally, also set `ADMIN_BOOTSTRAP_SECRET` before starting the server, e.g. `ADMIN_BOOTSTRAP_SECRET=test123 node test/dev-server.js`.

## What's NOT built yet

- Deducting wallet credit for an actual food/drink purchase at the till (as opposed to the generic "deduct to correct a mistake" tool, which already exists) — the rest of the step-6 till tool
- Auto-crediting online top-ups through a payment gateway, so a customer paying through a future app/online flow doesn't need a staff member to key it in — on hold until the gateway itself is set up (expected around January 2027); manual staff top-ups/deductions stay in place permanently for cash handled at the till either way
- The automatic renewal reminder job — step 7, and it depends on the WhatsApp template mentioned above being approved
- Face ID / fingerprint login (raised as a future "WeChat Pay style" option) — this would layer on top of the PIN/session system already built, using a web standard (WebAuthn) that works in a browser or PWA, not just a native app; not started yet
