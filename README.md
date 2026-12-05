# Eden Creators

Content campaigns for Eden products (Onnit, Apex Human, Maker, Internly, and more). Creators sign in with an email link, join campaigns, submit their post links, and climb a leaderboard. The team reviews videos, records engagement, and sees payouts in the admin page.

## How it's built
- Static site (HTML, CSS, JavaScript), hosted on Vercel.
- Supabase for sign-in (email magic link) and the database. Security rules live in the database (`supabase/schema.sql`), so the public anon key is safe in the site code.
- Without Supabase settings, the site runs in demo mode with sample data stored in the browser.

## Pages
- `index.html`: campaign board (live, upcoming, ended, joined; filter by product)
- `quest.html?q=<link-name>`: rewards, brief, rules, leaderboard, approved videos, submit form
- `me.html`: the creator's campaigns, video statuses, and profile
- `admin.html`: overview, review videos, campaigns and reward builder, engagement entry and paste import, payouts with CSV, brands, creators, team
- `r.html` (served at `/r/<code>`): a creator's link. Counts the open, then sends the visitor to the campaign's destination with `?ref=<code>` and UTM tags.

## Reward types (mix any per campaign)
- Cash prize for a rank range (e.g. 1st, or 2nd to 3rd)
- Engagement pool split by each creator's share of total engagement
- Fixed amount per approved video, with an optional cap
- Referral commission (shown on the campaign; tracked in the product's own referral system)
- Product prize (phone, speaker…) for a rank range, with an optional photo

## Going live
1. Create a Supabase project. In SQL Editor run `supabase/schema.sql`, `supabase/tracking.sql`, then `supabase/seed.sql`.
2. Add admins: `insert into public.admins (email) values ('you@edenholdingsinc.com');`
3. In Authentication > URL Configuration set the Site URL to the Vercel address and add it to Redirect URLs.
4. Put the project URL and anon key in `assets/js/config.js`.
5. Import the repo in Vercel (no build step, output is the repo root).

## Server-side rules (can't be skipped from the browser)
- Only admins can create campaigns, review videos, or record engagement.
- Creators must join a campaign before submitting, only while it's live, with a post date inside the campaign dates.
- Links must be real TikTok, Instagram, Facebook, YouTube, Threads, or X links; the same video can't be submitted twice.
- Per-campaign video limit and 20 submissions per creator per day.
- New submissions are always "pending"; creators can't change them after sending.
- The public only sees display names, approved videos, and leaderboard totals. Emails stay private.

## Sign-up tracking
- Each creator gets a link per campaign (`/r/<code>`). Opens are counted once per visitor per day.
- The link sends people to the campaign's destination (or the brand's site) with `?ref=<code>&utm_source=edencreators&utm_medium=creator&utm_campaign=<campaign>`.
- Products report sign-ups by calling `record_conversion` with their brand's secret key (Admin > Sign-ups shows the key and an example). The same user ID counts once per brand.
- Products that can't report automatically: paste `code, user_id` or `code, count` lines in Admin > Sign-ups.
- Rewards can pay per sign-up, and a campaign's leaderboard can rank by sign-ups instead of engagement.
