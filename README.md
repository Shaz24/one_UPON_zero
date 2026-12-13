# oneUPONzero — *Find your kind of curious.*

An interest-based social platform connecting curious, introverted students and young professionals through niche communities, thoughtful text discussions, and weighted interest matching.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, `lucide-react`, `react-router-dom`, `@tanstack/react-query`, `react-hook-form`, `zod`
- **Backend:** Supabase (Auth, PostgreSQL, Row Level Security, Realtime, Storage, Edge Functions)
- **Design System:** *oneUPONzero — Obsidian Glass* (`#090D16` background, `#101827` surface, `#151E30` card, `#398BFF` primary, `#65C9FF` secondary, `#9AABFF` highlight)

## Environment Variables

Copy `.env.example` to `.env` and populate your Supabase project credentials:

```bash
cp .env.example .env
```

Required variables:

- `VITE_SUPABASE_URL` — Your Supabase Project URL
- `VITE_SUPABASE_ANON_KEY` — Your Supabase public `anon` key (never put `service_role` keys in frontend env vars)

## Database Setup (Supabase)

1. Create a new Supabase project.
2. Open the **SQL Editor** (or use Supabase CLI) and execute in order:
   - `supabase/migrations/202612080001_initial_schema.sql`
   - `supabase/migrations/202612080002_rls_and_storage.sql`
   - `supabase/seed.sql`
3. In **Authentication → Providers**, enable Email/Password and Google OAuth (set redirect URL to `https://your-domain/discover` and `http://localhost:5173/discover`).
4. Optional Edge Function: deploy `supabase/functions/moderate-report/index.ts` via `supabase functions deploy moderate-report`.
5. To promote a user to admin for `/admin` access, run in SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where username = 'your_username';
   ```

## Local Development

```bash
npm install
npm run dev
```

## Verification Commands

```bash
npm run build   # TypeScript typecheck (tsc -b) + Vite production bundle
npm run lint    # ESLint checks
```

## Production Deployment (Vercel)

1. Push repository to GitHub.
2. Import repository in Vercel (Framework Preset: `Vite`, Build Command: `npm run build`, Output Directory: `dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables.
4. Add `vercel.json` or SPA rewrite rule so all routes resolve to `/index.html` for React Router.


## AI Content Moderation & Child Safety Setup (Supabase Edge Functions)

1. Run the SQL migration `supabase/migrations/202612130002_ai_content_moderation.sql` in the Supabase SQL Editor (or via `supabase db push`).
2. Configure server-only secrets in Supabase (never in client `VITE_*` variables):
   ```bash
   supabase secrets set OPENAI_API_KEY=your_openai_api_key
   # Optional dedicated CSAM & Video classifiers / escalation hooks:
   # supabase secrets set CSAM_HASH_BLOCKLIST="sha256_1,sha256_2"
   # supabase secrets set CSAM_CLASSIFIER_ENDPOINT="https://..." CSAM_CLASSIFIER_KEY="..."
   # supabase secrets set CSAM_ESCALATION_WEBHOOK="https://..."
   # supabase secrets set VIDEO_CLASSIFIER_ENDPOINT="https://..." VIDEO_CLASSIFIER_KEY="..."
   ```
3. Deploy the Edge Functions:
   ```bash
   supabase functions deploy moderate-text
   supabase functions deploy moderate-media
   supabase functions deploy admin-moderate
   ```
4. All unmoderated media uploads are held in the private `quarantine-uploads` bucket until approved and promoted by `moderate-media` or `admin-moderate`. If the moderation API is unreachable or unconfigured, uploads fail closed in private quarantine until reviewed by a moderator at `/admin/moderation`.
