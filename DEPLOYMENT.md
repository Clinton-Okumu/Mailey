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
CORS_ALLOWED_ORIGINS=https://app.mailey-mail.co.ke
GEMINI_API_KEY=<optional>
GEMINI_MODEL=gemini-2.0-flash
GOOGLE_CLIENT_ID=<optional; add when enabling Google sign-in>
```

Then attach the custom domain `api.mailey-mail.co.ke` to the service.

Notes:
- `API_URL` is used to build email-verification links.
- `APP_URL` is used for post-verification redirects and CORS default.
- Keep the backend at one instance for now; rate limiters are in-memory.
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
VITE_CONTACT_ACCESS_KEY=ml_live_8196c5403c2c0f04444783e418c756a6
```

3. Add domain `mailey-mail.co.ke` (and optionally redirect `www.mailey-mail.co.ke` to the apex).
4. `Site/vercel.json` supplies the SPA fallback (`/features`, `/pricing`, `/contact`, `/blog`).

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
```

3. Add domain `app.mailey-mail.co.ke`.
4. `Frontend/vercel.json` supplies the SPA fallback (`/terms`, `/privacy`, `/docs`).

Preview deployments get `*.vercel.app` URLs, which are not in the backend CORS allowlist and are cross-site for the cookie — use production/custom domains for testing login.

## 6. DNS summary

- `mailey-mail.co.ke` / `www` → Vercel (Site project)
- `app.mailey-mail.co.ke` → Vercel (Frontend project)
- `api.mailey-mail.co.ke` → Orkestr custom domain
- Resend DNS records (SPF/DKIM/DMARC) → per Resend dashboard

## 7. Post-deploy checklist

1. `GET https://api.mailey-mail.co.ke/healthz` → `{"status":"ok"}`.
2. Register on `https://app.mailey-mail.co.ke`; verification email arrives from `forms@mailey-mail.co.ke`; link points to `https://api.mailey-mail.co.ke/api/v1/auth/verify?...` and redirects back to `https://app.mailey-mail.co.ke/?verified=1`.
3. Login works (cookie set on `api.mailey-mail.co.ke`, no CORS errors).
4. Create a form, send a test email, verify Inbox + pagination.
5. Submit the contact form at `https://mailey-mail.co.ke/contact`.
6. Confirm `/pricing`, `/features`, `/contact`, `/docs`, `/terms`, `/privacy` load directly on refresh.
