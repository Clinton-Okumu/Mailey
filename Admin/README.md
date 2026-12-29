# Mailey Admin

Staff-only console for managing Mailey users and viewing per-user usage. Built with React 19, Vite, TypeScript, and Tailwind CSS (pnpm), matching the `Frontend/` dashboard setup.

## Authentication

Email + password OR Google sign-in. There is no sign-up; access is limited server-side to a single allowlisted admin account.

1. The login form posts to the existing `POST /api/v1/auth/login` endpoint, setting the Mailey session cookie. "Continue with Google" uses Google Identity Services with the same OAuth client as the dashboard (`VITE_GOOGLE_CLIENT_ID`) and posts to `POST /api/v1/auth/google`.
2. Any other account is immediately signed out and rejected.
3. `GET /api/v1/admin/me` is guarded server-side by `RequireAuth` + `RequireAdmin`, which requires both `users.is_admin` and membership in the admin email allowlist (`ADMIN_EMAILS`, defaulting to `clintonomondiokumu@gmail.com`).

The backend promotes the allowlisted account on startup (`PromoteAdmins`). Override the allowlist only if you deliberately want a different admin email:

```bash
# Backend env
ADMIN_EMAILS=clintonomondiokumu@gmail.com
```

The admin email is never hardcoded in the Admin frontend bundle — enforcement lives entirely in the backend (`ADMIN_EMAILS` + `users.is_admin`).

Add the admin app's origin to the backend's `CORS_ALLOWED_ORIGINS` and, for Google sign-in, to the Google Cloud OAuth client's authorized JavaScript origins. Local dev proxies `/api` through Vite to `localhost:8080`, so no CORS entry is needed there, but the Google button still needs the admin dev origin authorized (or use the email/password form).

## Local development

```bash
cd Admin
cp .env.example .env.local
pnpm install
pnpm dev   # http://localhost:5175
```

Because the admin app runs on its own origin, the backend's `CORS_ALLOWED_ORIGINS` must include `http://localhost:5175` in development and the deployed admin origin in production.

## Build & lint

```bash
pnpm lint
pnpm build
```
