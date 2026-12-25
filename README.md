# Mailey

Mailey is an API-key-driven form-to-email backend for static websites, engineered to run on $0/month permanent free tiers — with an optional dashboard Inbox, Leads pipeline, and hosted MCP server for AI agents.

Developers point standard HTML `<form>` elements or `fetch()` calls at `POST /submit` with a public `ml_live_...` access key. Mailey validates the request, filters spam, formats the submitted fields into an auto-escaped HTML email, and dispatches it via Resend directly to the key owner's verified email address. Non-test submissions are also persisted so they can be read in the dashboard Inbox, tracked as Leads, and managed via the REST API or MCP; no file attachments are stored.

## Architecture

- **Backend (`Backend/`):** Go (`net/http`, `pgx/v5`, `golang.org/x/crypto/bcrypt`, `golang.org/x/time/rate`). Compiles to a single static binary (~15-20 MB RAM) via a multi-stage `golang:alpine -> scratch` Dockerfile.
- **Database:** PostgreSQL (Neon, Supabase, or local Postgres). Stores `users`, `access_keys`, `submissions`, `leads`, and `api_tokens` (SHA-256 hashes only) — never file attachments. Dashboard test emails are not persisted.
- **Email Transport:** Resend REST API abstracted behind a `MailProvider` interface, with a local stdout `LogProvider` fallback when `RESEND_API_KEY` is unset.
- **Rate Limiting:** In-memory per-IP and per-key token buckets with periodic TTL eviction.
- **AI Lead Triage (Opt-In, Fail-Open):** Gemini Flash classifier wrapped in a strict `1.5s` timeout for spam filtering, intent tagging, and `mailto:` reply draft generation. Falls back to standard delivery on timeout or error.
- **Dashboard (`Frontend/`):** React 19, Vite, TypeScript, and Tailwind CSS. Includes forms, Inbox, Leads pipeline, live test emails, per-form Copy AI prompts, a GitBook-style Documentation portal, and Agent access with scoped API-token management.
- **MCP Server (`POST /mcp`):** Hosted Streamable-HTTP Model Context Protocol server authenticated by scoped personal API tokens (`ml_tok_...`, scopes `read` < `write` < `manage`) or a dashboard session JWT. Destructive tools require `manage` scope and `confirm_destructive=true`. See Docs → MCP Server.
- **Marketing & Docs (`Site/`):** Static marketing site and `/llms.txt` for AI coding-agent onboarding.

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

- Go 1.27+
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

   Database tables (`users`, `access_keys`, `submissions`, `leads`, `api_tokens`) are created automatically on backend startup.

## Form Integration

### Standard HTML Form

```html
<form action="https://api.mailey-mail.co.ke/submit" method="POST">
  <input type="hidden" name="accessKey" value="ml_live_your_public_key" />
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
const res = await fetch("https://api.mailey-mail.co.ke/submit", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  body: JSON.stringify({
    accessKey: "ml_live_your_public_key",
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

## MCP Server

AI agents (Claude Code, Cursor, Claude Desktop, and other MCP clients) can manage your Mailey account over Streamable HTTP at `POST /mcp`. Create a scoped API token in **Agent access → API tokens** (shown once; only its hash is stored), then configure your client with `Authorization: Bearer ml_tok_...`.

| Scope | Allows |
| --- | --- |
| `read` | List forms, submissions, and leads; read account |
| `write` | Read + create/update forms, update submissions, track/update leads |
| `manage` | Write + rotate keys and delete records — destructive tools also require `confirm_destructive=true` |

Example (Claude Code):

```bash
claude mcp add --transport http mailey https://api.example.com/mcp \
  --header "Authorization: Bearer ml_tok_..."
```

Full setup, tool reference, and workflows live in the dashboard **Docs → MCP Server** page.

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
