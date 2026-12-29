# Mailey deployment guide

Target stack:

| Service | Domain | Host |
| --- | --- | --- |
| Marketing site (`Site/`) | `https://mailey-mail.co.ke` | Vercel (free) |
| Dashboard (`Frontend/`) | `https://app.mailey-mail.co.ke` | Vercel (free) |
| Go API (`Backend/`) | `https://api.mailey-mail.co.ke` | Orkestr (Docker) |
| PostgreSQL | Neon | Neon free tier |

Because `app.mailey-mail.co.ke` and `api.mailey-mail.co.ke` are same-site subdomains of `mailey-mail.co.ke`, the `SameSite=Lax` session cookie and strict CORS allowlist work without an API proxy.

## 1. Neon (database)

1. Create a Neon project and database `mailey`.
2. Copy the **pooled** connection string (with `sslmode=require`).
3. No manual SQL needed — the backend runs migrations on startup (`account_type`, `google_sub`, tables, indexes).

## 2. Orkestr (backend)

Build from `Backend/Dockerfile` (multi-stage Go 1.27 → scratch). Set the service port to `8080` (or let `PORT` be injected) and health check to `GET /healthz`.

Environment variables:

```env
ENV=production
PORT=8080
DATABASE_URL=postgresql://<user>:<pass>@<neon-pooled-host>/mailey?sslmode=require
JWT_SECRET=<at least 32 random characters>
RESEND_API_KEY=re_<your_resend_key>
MAIL_FROM="Mailey <forms@mailey-mail.co.ke>"
API_URL=https://api.mailey-mail.co.ke
APP_URL=https://app.mailey-mail.co.ke
CORS_ALLOWED_ORIGINS=https://app.mailey-mail.co.ke,https://admin.mailey-mail.co.ke
ADMIN_EMAILS=clintonomondiokumu@gmail.com
GEMINI_API_KEY=<optional>
GEMINI_MODEL=gemini-2.0-flash
GOOGLE_CLIENT_ID=<optional; add when enabling Google sign-in>
# Only set if Orkestr fronts the API with a trusted reverse proxy whose IPs
# should be allowed to set CF-Connecting-IP / X-Forwarded-For (comma-separated
# IPs/CIDRs). Leave unset to ignore forwarding headers entirely.
TRUSTED_PROXY_CIDRS=
```

Then attach the custom domain `api.mailey-mail.co.ke` to the service.

Notes:
- `API_URL` is used to build email-verification links.
- `APP_URL` is used for post-verification redirects and CORS default.
- Keep the backend at one instance for now; rate limiters are in-memory.
- Set `TRUSTED_PROXY_CIDRS` only to your platform proxy's source IPs/CIDRs. Client-IP based rate limits ignore `CF-Connecting-IP`/`X-Forwarded-For` unless the immediate peer is in that list, preventing header-spoofing bypasses.
- Verify `curl https://api.mailey-mail.co.ke/healthz` returns `{"status":"ok"}`.

## 3. Resend (email)

1. Add domain `mailey-mail.co.ke` in Resend → Domains.
2. Add the SPF/DKIM (and DMARC if shown) DNS records Resend provides.
3. Wait until the domain status is **Verified**.
4. Ensure the Orkestr `RESEND_API_KEY` and `MAIL_FROM="Mailey <forms@mailey-mail.co.ke>"` are set.

Without a verified domain, Resend's `onboarding@resend.dev` sender can only deliver to your own Resend account address.

## 4. Vercel — marketing site

1. Import this repository as a Vercel project:
   - Root Directory: `Site`
   - Framework Preset: Vite
   - Install Command: `pnpm install --frozen-lockfile`
   - Build Command: `pnpm build`
   - Output Directory: `dist`
   - Node.js version: 22.x or 24.x
2. Environment variables (Production):

```env
VITE_API_URL=https://api.mailey-mail.co.ke
VITE_APP_URL=https://app.mailey-mail.co.ke
VITE_CONTACT_ACCESS_KEY=ml_live_your_key_here
```

3. Add domain `www.mailey-mail.co.ke` as the primary domain and redirect the apex `mailey-mail.co.ke` to `www` — canonical URLs, sitemap, robots, OG tags, and `llms.txt` all use `https://www.mailey-mail.co.ke`.
4. `Site/vercel.json` supplies the SPA fallback (`/features`, `/pricing`, `/contact`, `/blog`). `pnpm build` runs `scripts/prerender.mjs` after Vite build, injecting prerendered markup into each route's static HTML for crawlers (full content in the initial HTML, hydrated by React in the browser).

## 5. Vercel — dashboard

1. Import the same repository as a second Vercel project:
   - Root Directory: `Frontend`
   - Framework Preset: Vite
   - Install Command: `pnpm install --frozen-lockfile`
   - Build Command: `pnpm build`
   - Output Directory: `dist`
   - Node.js version: 22.x or 24.x
2. Environment variables (Production):

```env
VITE_API_URL=https://api.mailey-mail.co.ke
VITE_SITE_URL=https://mailey-mail.co.ke
VITE_GOOGLE_CLIENT_ID=<optional; add when enabling Google sign-in>
# Only set if Orkestr fronts the API with a trusted reverse proxy whose IPs
# should be allowed to set CF-Connecting-IP / X-Forwarded-For (comma-separated
# IPs/CIDRs). Leave unset to ignore forwarding headers entirely.
TRUSTED_PROXY_CIDRS=
```

3. Add domain `app.mailey-mail.co.ke`.
4. `Frontend/vercel.json` supplies the SPA fallback (`/terms`, `/privacy`, `/docs`).

Preview deployments get `*.vercel.app` URLs, which are not in the backend CORS allowlist and are cross-site for the cookie — use production/custom domains for testing login.

## 6. Vercel — admin console

1. Import the same repository as a third Vercel project:
   - Root Directory: `Admin`
   - Framework Preset: Vite
   - Install Command: `pnpm install --frozen-lockfile`
   - Build Command: `pnpm build`
   - Output Directory: `dist`
   - Node.js version: 22.x or 24.x
2. Environment variables (Production):

```env
VITE_API_URL=https://api.mailey-mail.co.ke
VITE_GOOGLE_CLIENT_ID=<same Google OAuth Web Client ID as the dashboard>
```

3. Add domain `admin.mailey-mail.co.ke`.
4. In Google Cloud Console → the dashboard's OAuth client, add `https://admin.mailey-mail.co.ke` to **Authorized JavaScript origins** so "Continue with Google" works.
5. `Admin/vercel.json` supplies the SPA fallback, `X-Robots-Tag: noindex, nofollow`, immutable caching for `/assets/*`; `Admin/public/robots.txt` disallows crawling.

Admin access is managed in-app under **Admin users**. `ADMIN_EMAILS` on the backend bootstraps/promotes existing accounts to `users.is_admin` on startup; the owner account (`clintonomondiokumu@gmail.com`) is the default. Keep `CORS_ALLOWED_ORIGINS` on the backend including `https://admin.mailey-mail.co.ke` or admin login/API calls will fail CORS.

Preview deployments get `*.vercel.app` URLs, which are not in the backend CORS allowlist or the Google OAuth origins — use the production/custom domain for testing admin login.

## 7. DNS summary

- `www.mailey-mail.co.ke` → Vercel (Site project, primary); `mailey-mail.co.ke` → redirects to www
- `app.mailey-mail.co.ke` → Vercel (Frontend project)
- `admin.mailey-mail.co.ke` → Vercel (Admin project; usually `CNAME admin → cname.vercel-dns.com`)
- `api.mailey-mail.co.ke` → Orkestr custom domain
- Resend DNS records (SPF/DKIM/DMARC) → per Resend dashboard

## 8. Post-deploy checklist

1. `GET https://api.mailey-mail.co.ke/healthz` → `{"status":"ok"}`.
2. Register on `https://app.mailey-mail.co.ke`; verification email arrives from `forms@mailey-mail.co.ke`; link points to `https://api.mailey-mail.co.ke/api/v1/auth/verify?...` and redirects back to `https://app.mailey-mail.co.ke/?verified=1`.
3. Login works (cookie set on `api.mailey-mail.co.ke`, no CORS errors).
4. Create a form, send a test email, verify Inbox + pagination.
5. Submit the contact form at `https://mailey-mail.co.ke/contact`.
6. Confirm `/pricing`, `/features`, `/contact`, `/docs`, `/terms`, `/privacy` load directly on refresh.
7. `https://admin.mailey-mail.co.ke` loads the sign-in card with no CORS errors calling `https://api.mailey-mail.co.ke/api/v1/auth/me`.
8. Sign in with the owner account (password or Google); Overview shows health + totals, and Users / Usage / Admin users / Error tracking / Security / Storage load. A non-admin account gets 403 and unauthenticated `/api/v1/admin/*` returns 401.
9. Response headers on the admin app include `X-Robots-Tag: noindex, nofollow` and immutable caching for `/assets/*`.
