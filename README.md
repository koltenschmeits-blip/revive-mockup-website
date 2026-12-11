# Revive Pressure Washing website

Fast, mobile-first site for Revive Pressure Washing (Dallas–Fort Worth). Every quote request, call tap and text tap is saved with its source, so you can see which marketing actually brings jobs.

Built with Astro, Tailwind, GSAP and Supabase, hosted on Vercel.

## Edit content
Almost everything lives in **`src/config/site.ts`**: phone, email, cities, surfaces (driveway, house, fence), the flat price per sq ft, reviews. Anything marked `PLACEHOLDER` must be replaced before launch.

Real before/after photos for the "Wash it yourself" game: put them in `public/jobs/` and use `<WashIt before="/jobs/x-before.jpg" after="/jobs/x-after.jpg" />` in `src/pages/index.astro`.

## Shareable preview (no backend)
`./scripts/build-preview.sh` builds a static copy into `preview/` with booking and tracking switched off (`PUBLIC_DEMO=1`).

## Go live (one time, ~15 min)
1. **Supabase** (free): create a project → SQL Editor → paste `supabase/schema.sql` → Run.
2. **Vercel** (free): Import this GitHub repo. Add environment variables from `.env.example`:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API).
   Optional: `RESEND_API_KEY` + `LEAD_NOTIFY_EMAIL` to get an email per lead.
3. Point your domain at Vercel and set `site` in `astro.config.mjs`.

Until Supabase keys are set, the site still works; leads are only printed to the Vercel function logs.

## Tracking how it works
- Every link you share should carry UTM tags, e.g. `?utm_source=gbp` (Google Business Profile), `?utm_source=facebook&utm_medium=paid`, `?utm_source=yard_sign`, `?utm_source=nfc_card`.
- Google/Meta/Microsoft/TikTok click IDs and referrers are detected automatically.
- First touch (how they first found you) and last touch (the visit that converted) are both stored.
- **Report:** Supabase → Table Editor → `monthly_by_source` view: form leads, call taps, text taps, booked jobs and revenue per source per month.
- Mark leads `booked` and enter `job_value` in the `leads` table as jobs close, so revenue shows up by source.

Limit: a "call tap" means someone tapped the number on the site, not that the call connected. For exact call tracking, add a tracking number later (CallRail or similar).

## Develop
```sh
npm install
npm run dev     # http://localhost:4321
npm run build
```
