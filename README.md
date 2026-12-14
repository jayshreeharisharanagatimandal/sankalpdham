# Sankalp Dham Admin

Next.js admin app backed by Supabase Auth and Postgres. Sign-in uses a phone number and password. Email is optional contact information only.

## New Supabase project

1. Create a Supabase project and copy its Project URL, publishable key, secret key, and database password from the Supabase Dashboard.
2. Enable Phone authentication and disable Email authentication under **Authentication → Sign In / Providers**. Set the site URL and allowed redirect URLs to the Vercel domain after deployment.
3. Apply the database migrations from this repository:

   ```sh
   supabase login
   supabase link --project-ref xxdmzfxjfzljhhhstfoo
   supabase db push --remote
   ```

   The supplied port `6543` URL is the Transaction pooler. For migration commands that use a connection string, use the Session pooler on port `5432` (or the Dashboard's direct connection URL), and URL-encode special characters in its password.

4. Seed the phone-based Super Admin from a trusted machine after applying migrations. Copy `.env.example` to `.env.local`, fill the Supabase API keys, and set `ADMIN_PASSWORD` to a password of at least six characters. Then run:

   ```sh
   npm run seed:admin
   ```

   The default Super Admin number is `9909520532`. `ADMIN_PASSWORD` is a local bootstrap secret and should not be added to Vercel.

## Vercel environment variables

Add these in **Vercel → Project → Settings → Environment Variables**, for Production and any Preview environment that should connect to Supabase:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxdmzfxjfzljhhhstfoo.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Copy the `sb_publishable_...` key from Supabase **API Keys** |
| `SUPABASE_SECRET_KEY` | Copy the `sb_secret_...` key from Supabase **API Keys**; server-only, no `NEXT_PUBLIC_` prefix |
| `NEXT_PUBLIC_SITE_URL` | The actual Vercel domain, for example `https://your-project.vercel.app` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name (needed for expense proof uploads) |
| `CLOUDINARY_API_KEY` | Cloudinary API key (needed for expense proof uploads) |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret (server-only; needed for expense proof uploads) |

The app uses Supabase's API, so do **not** add the Postgres connection URL or database password to Vercel. Keep `SUPABASE_DB_URL` in a trusted local environment for database tooling only. Do not add `ADMIN_PASSWORD` or `RESET_DATABASE_CONFIRM` to Vercel.

After setting variables, redeploy the Vercel project. Update Supabase's site URL and redirect allowlist to match the deployed domain.

## Local development

```sh
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000/admin/login`.

Use `npm run lint` and `npx tsc --noEmit` for code checks. `npm run db:reset:seed` is destructive: it deletes all app data and Auth accounts before recreating the Super Admin. It requires `RESET_DATABASE_CONFIRM=DELETE_ALL_APP_DATA_AND_USERS`; do not run it for routine deployment.
