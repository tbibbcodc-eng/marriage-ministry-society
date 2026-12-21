# Marriage & Ministry Society

The community platform for the Marriage & Ministry Society. One Cloudflare Worker, one database, one bucket.
Built from the plan in "How to build your own community platform" and the brand sheet in `docs/brand-sheet.webp`.

## What is in it

- **Spaces** with posts and threaded comments. Each space names which roles can see it.
- **The Track**: ten levels, 30 days apart, counted from each couple's own join date. A level opens only when the date has passed **and both spouses** have marked the previous level's together step. The page says who is waiting on whom, and emails the other spouse.
- **Society Sessions**: live rooms through Daily, with host controls for admins. The room appears on the event page 30 minutes before start.
- **Replay pipeline**: when Daily finishes a recording it calls `/webhooks/daily`. The recording is pulled into Bunny Stream, the transcript is summarized with chapters through the Anthropic API, and a draft replay post lands in Sessions for an admin to publish.
- **The Vault**: file downloads stored in R2, gated by role.
- **Thrive Tracker**: one check-in per person per day, a 30-day round and a streak.
- **Roles, not payments**: Founding couple, Early signup, Member. An admin grants them. No checkout, no Stripe.
- **The Jethro Report**: anonymized counts for partner pastors, on screen and as CSV. No names ever leave the database.
- **Weekly email digest** every Monday.
- **Sign-in by email link.** No passwords stored anywhere.
- **Installable on a phone** (PWA manifest and service worker). Push notifications are not built yet.

## Stack

| Piece | Tool |
| --- | --- |
| App | [Hono](https://hono.dev) on a Cloudflare Worker, server-rendered HTML |
| Hosting | Cloudflare Workers with static assets, deployed from GitHub |
| Database | Cloudflare D1 |
| Files | Cloudflare R2 |
| Live rooms | Daily |
| Video | Bunny Stream |
| Email | Cloudflare Email Sending (built in), or Resend |
| Summaries | Anthropic API (optional) |

The plan said Cloudflare Pages. Workers with static assets is the same thing with Cloudflare's current tooling, and D1 and R2 bind the same way.

## Run it locally

```bash
npm install
cp .dev.vars.example .dev.vars   # put your email in ADMIN_EMAILS
npm run db:migrate:local
npm run db:seed:local
npm run dev
```

Open http://localhost:8787, click **Join the Society**, and fill in the form. With no email key set, the sign-in link is shown on the page instead of emailed. Sign in with the email you put in `ADMIN_EMAILS` and you get the **Admin** tab.

## Deploy

1. Create the database and bucket once:
   ```bash
   npx wrangler d1 create society-db
   npx wrangler r2 bucket create society-vault
   ```
   Paste the database id into `wrangler.jsonc` under `database_id`.
2. Set `SITE_URL` in `wrangler.jsonc` to your real domain and put your email in `ADMIN_EMAILS`.
3. Email: in the Cloudflare dashboard go to Compute → Email Service → Email Sending → Onboard Domain and pick the domain in `EMAIL_FROM`. Cloudflare adds the DNS records. On the Workers Free plan mail only reaches verified addresses; the Workers Paid plan lifts that. Resend works instead if you set its key below and remove the `send_email` binding.
4. Add secrets. Every one is optional; a missing key turns that feature off.
   ```bash
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put DAILY_API_KEY
   npx wrangler secret put DAILY_WEBHOOK_SECRET
   npx wrangler secret put BUNNY_API_KEY
   npx wrangler secret put ANTHROPIC_API_KEY
   ```
   Bunny's library id is not secret and goes in `wrangler.jsonc` as `BUNNY_LIBRARY_ID`.
5. Migrate and seed the live database, then deploy:
   ```bash
   npm run db:migrate
   npm run db:seed
   npm run deploy
   ```
6. Deploys from GitHub run through `.github/workflows/deploy.yml`, by hand from the Actions tab until the secret exists. It needs one repository secret, `CLOUDFLARE_API_TOKEN`, set under Settings → Secrets and variables → Actions. The token needs Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit and DNS Edit.
7. In the Daily dashboard, add a webhook pointing at `https://your-domain/webhooks/daily` for the events `recording.ready-to-download` and `transcript.ready-to-download`. Turn on cloud recording and transcription for the rooms the app creates (it already asks for cloud recording).

## Where things live

```
migrations/0001_init.sql   database tables
seed.sql                   starter spaces and the ten Track levels
src/index.tsx              every route, the replay pipeline, the weekly digest
src/drip.ts                the Track unlock rules
src/auth.ts                email-link sign-in and sessions
src/daily.ts, bunny.ts, email.ts, ai.ts   one small client each
src/views/                 page templates
public/                    CSS, icons, manifest, service worker
```

## Not built yet

- Push notifications (the PWA is installable, but nothing pushes).
- The "Ask the Society" AI assistant.
- Emoji reactions, @mentions, slash commands.
- Real seal artwork: `public/seal.svg` is a placeholder in the right shape and colour.
- Binggo Wood Display is not a free font, so headlines fall back to Playfair Display as the brand sheet allows.
