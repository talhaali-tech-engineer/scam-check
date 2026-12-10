# 🛡️ Scam Check

Got a text, email or call that feels off? Paste it in. Scam Check shows the warning signs straight away (rushing you, odd links, gift cards or crypto, asking for codes, parcel-fee tricks, "Hi Mum" messages…), and everyone else votes live: **scam** or **legit**.

Built at Supabase Builder Day London, 10 December 2026.

## How it works

- One page, plain HTML, CSS and JavaScript. No build step.
- **Supabase** stores the reports in one table, `scam_reports`.
- **Row-level security:** anyone can read and add a report, but nobody can edit or delete one. Votes only change through the `scam_vote()` function, one vote at a time.
- **Realtime:** new reports and votes appear on everyone's screen as they happen.
- The warning-sign checker runs in the browser as you type, so nothing is sent until you post.

## Run your own

1. Create a Supabase project and run `supabase/schema.sql` in the SQL editor.
2. Put the project URL and publishable (anon) key in `config.js`.
3. Serve the folder (any static host, e.g. GitHub Pages).

Posts are public: remove names, account numbers and anything personal before posting.
