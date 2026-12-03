# Civic Lens live prototype

Tester app: `index.html`  ·  Team console: `team.html`  ·  Offline demo (original, no network): `demo.html`

## One-time setup
1. **Supabase → SQL Editor:** paste all of `supabase/schema.sql` and Run (safe to run again; your data and passcode are kept).
   On the very first run, change `PUT-YOUR-PASSCODE-HERE` to your team passcode first.
2. **Edit `js/config.js`:** paste the Project URL and the anon/publishable key (Project Settings → API). Never the secret key.
3. **Upload to GitHub:** in your repo choose Add file → Upload files, drag the whole `live` folder in, Commit.
   Wait about a minute, then open `https://amankdhillon.github.io/civic-lens-prototype/live/team.html?s=TEST1`.

## Links (replace TEST1 with the session code)
- Testers: `.../live/?s=CODE`  (the team console shows this as a QR code)
- Team console: `.../live/team.html?s=CODE`  (asks for the passcode; do not share it)
- Teammates who post live (e.g. "College council chair"): `.../live/?s=CODE&team=1`, they enter a title and the passcode.
- Several fake phones in one browser for testing: add `&as=1`, `&as=2`, … to the tester link.

## Run-day checklist
1. Open the team console with a fresh code (e.g. `?s=SUNGOD`) and click **Create session**.
2. Project the QR. Wait for joins (the count updates live).
3. Optional: **Add starter posts** so discussions don't open empty.
4. **Start the session** (tap twice). Check the preview first; use *Number of reps* to override.
5. Per decision: **Open the discussion → Close → Start the vote → Show the result** (two taps each; "Step back" if you misclick).
6. Before closing a discussion: Summaries tab → Publish. Reports arrive live in the Reports tab; "Fix the planted error" rewrites the bullet.
7. Results tab: type the "what changed" note before showing the result.
8. Export tab: download the CSVs before you reset.

## Dry run
After Start, click **Add 15 test bots**, then **Make bots act** at each stage (posts while Open, reports while Closed, votes while Vote). Reset (type RESET) or just use a new code for the real session.

## Notes
- Phones update by live subscription plus a 7 second safety refresh; the console refreshes every 3 seconds.
- Votes, rep votes and reports are not readable from any phone. Phones only get totals.
- Late joiners after Start are dropped into a random group.
