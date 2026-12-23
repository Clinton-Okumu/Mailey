# Mailey

Mailey is a stateless, API-key-driven form-to-email backend for static websites, engineered to run on $0/month permanent free tiers.

Developers point standard HTML `<form>` elements or `fetch()` calls at `POST /submit` with a public `ml_live_...` access key. Mailey validates the request, filters spam, formats the submitted fields into an auto-escaped HTML email, and dispatches it via Resend directly to the key owner's verified email address without storing form payloads or attachments.

## Architecture

- **Backend (`Backend/`):** Go (`net/http`, `pgx/v5`, `golang.org/x/crypto/bcrypt`, `golang.org/x/time/rate`). Compiles to a single static binary (~15-20 MB RAM) via a multi-stage `golang:alpine -> scratch` Dockerfile.
- **Database:** PostgreSQL (Neon, Supabase, or local Postgres). Stores only `users` and `access_keys`—never form submissions or files.
- **Email Transport:** Resend REST API abstracted behind a `MailProvider` interface, with a local stdout `LogProvider` fallback when `RESEND_API_KEY` is unset.
- **Rate Limiting:** In-memory per-IP and per-key token buckets with periodic TTL eviction.
- **AI Lead Triage (Opt-In, Fail-Open):** Gemini Flash classifier wrapped in a strict `1.5s` timeout for spam filtering, intent tagging, and `mailto:` reply draft generation. Falls back to standard delivery on timeout or error.
- **Dashboard (`Frontend/`):** React 19, Vite, TypeScript, and Tailwind CSS (`pnpm`, `oxlint`).
- **Marketing & Docs (`Site/`):** Static marketing site, documentation, and `/llms.txt`.

## Repository Structure

```text
Mailey/
├── Backend/                 # Go HTTP API server, stores, mailer, AI classifier, & Dockerfile
│   ├── main.go
│   └── internal/
│       ├── ai/              # Timeout-bounded spam/intent classifier
│       ├── api/             # Auth, access key, and public /submit handlers
│       ├── app/             # Config, DB, stores, mailer, and limiter wiring
│       ├── mailer/          # MailProvider interface, Resend client, & HTML templates
│       ├── middleware/      # JWT auth, CORS, and in-memory rate limiters
│       ├── routes/          # HTTP route registration
│       ├── store/           # pgxpool setup, migrations, user & key stores
│       ├── tokens/          # HS256 JWT and ml_live_ key generation
│       └── utils/           # JSON/HTML response and validation helpers
├── Frontend/                # React 19 + Vite + TypeScript + Tailwind dashboard
├── Site/                    # Marketing site & documentation
├── dev.sh                   # Starts Backend and Frontend together for local dev
└── GEMINI.md                # Engineering context and architecture guidelines
```

## Local Development

### Prerequisites

- Go 1.24+
- Node.js 20+ and `pnpm`
- PostgreSQL 14+ (local, Neon, or Supabase)

### Setup

1. Create a local PostgreSQL database:

   ```bash
   createdb mailey_db
   ```

2. Configure backend environment variables:

   ```bash
   cp Backend/.env.example Backend/.env
   ```

   Set `DATABASE_URL` in `Backend/.env` (for example, `postgres://localhost:5432/mailey_db?sslmode=disable`).
   To send real emails, set `RESEND_API_KEY` and `MAIL_FROM` (the sender domain must be verified in Resend, or use `onboarding@resend.dev` while testing). Leaving `RESEND_API_KEY` empty uses the local `LogProvider` and prints each outbound email, including its text body and verification link, to the backend log.

3. Install frontend dependencies:

   ```bash
   cd Frontend && pnpm install && cd ..
   ```

4. Start both servers together:

   ```bash
   ./dev.sh
   ```

   - Backend API: `http://localhost:8080`
   - Dashboard UI: `http://localhost:5173`

   Database tables (`users` and `access_keys`) are created automatically on backend startup.

## Form Integration

### Standard HTML Form

```html
<form action="https://api.mailey.dev/submit" method="POST">
  <input type="hidden" name="accessKey" value="ml_live_your_public_key" />
  <input type="hidden" name="subject" value="New website inquiry" />
  <input type="text" name="_gotcha" style="display:none" tabindex="-1" autocomplete="off" />

  <label>
    Name
    <input type="text" name="name" required />
  </label>

  <label>
    Email
    <input type="email" name="email" required />
  </label>

  <label>
    Message
    <textarea name="message" required></textarea>
  </label>

  <button type="submit">Send</button>
</form>
```

### JavaScript `fetch()`

```js
const res = await fetch("https://api.mailey.dev/submit", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  body: JSON.stringify({
    accessKey: "ml_live_your_public_key",
    subject: "New website inquiry",
    name: "Jane Doe",
    email: "jane@example.com",
    message: "Hello from my static site.",
  }),
});

const data = await res.json();
```

### Reserved Magic Fields

The following fields are processed by Mailey and excluded from the rendered email body:

| Field | Purpose |
| --- | --- |
| `accessKey` | Required public `ml_live_...` key identifying the form. |
| `subject` | Customizes the outbound email subject line. |
| `redirectTo` | Validated `http://` or `https://` redirect URL for browser form submissions. |
| `replyTo` / `email` | Sets the outbound `Reply-To` header (validated single email address). |
| `honeypot` / `_gotcha` | Hidden anti-spam field; non-empty values return success silently without using quota. |

## Verification & Build

### Backend

```bash
cd Backend
go vet ./...
go test -race ./...
docker build -t mailey-backend .
```

### Frontend

```bash
cd Frontend
pnpm run lint
pnpm run build
```
