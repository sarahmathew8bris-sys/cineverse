# CINEVERSE
1. Install Node 20+.
2. `cp .env.example .env`, then fill in your TMDB token and Supabase keys.
3. `npm install && npm run dev`, then open http://localhost:5173

Anime search (Jikan) needs no key. The TMDB token stays in the Vite dev server; a hosted build needs its own `/api/tmdb` proxy.

## Cloud Login & Automatic Sync (Supabase)
CINEVERSE supports **Email / Password** login (with sign-up and password reset) and **automatic real-time cross-device sync** powered by Supabase Auth + Postgres. Everything syncs per account: your collection, watchlist, favourites, watching & episode progress, history logs, ratings, notes, and settings (name, avatar, theme).

### 1. Create a Supabase project & database table
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
   - This creates the `public.user_data` table with Row Level Security (each user can only access their own data) and enables Realtime updates.

### 2. Configure Email Auth & Redirect URLs
1. In Supabase Dashboard, go to **Authentication → Providers** and keep **Email** enabled.
2. Go to **Authentication → URL Configuration**:
   - **Site URL**: `https://cineverse-delta-fawn.vercel.app`
   - **Redirect URLs**: add both `https://cineverse-delta-fawn.vercel.app/**` and `http://localhost:5173/**`

### 3. Add Environment Variables in Vercel
In your Vercel project (**Settings → Environment Variables**), add:
- `VITE_SUPABASE_URL` — from Supabase **Project Settings → API → Project URL**
- `VITE_SUPABASE_ANON_KEY` — from Supabase **Project Settings → API → anon public key**

Then **Redeploy** the project in Vercel so Vite picks up the new build-time variables.

### Importing an existing local browser profile
If you previously used CINEVERSE's local profile lock on a browser, signing in with email on that same browser will automatically detect your old local profile and show a one-click **Import** banner so your library moves into your cloud account and syncs to all your other devices.
